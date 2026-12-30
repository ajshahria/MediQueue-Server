const { z } = require('zod');
const { IANAZone } = require('luxon');
const { ApiError } = require('./errors');

const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'ICT', 'Programming', 'Accounting', 'Economics', 'Bangla', 'Art', 'Music'];
const LEVELS = ['Primary', 'Secondary', 'Higher secondary', 'University', 'Adult'];
const MODES = ['online', 'in-person', 'both'];
const SORTS = ['top', 'price_asc', 'price_desc', 'reviews', 'newest'];

const text = (min, max) => z.string().trim().min(min).max(max);
const httpsUrl = z.url({ protocol: /^https$/ }).max(500);
const list = (options, max) => z.array(z.enum(options)).min(1).max(max).transform((values) => [...new Set(values)]);
const time = z.string().regex(/^(([01]\d|2[0-3]):(00|30)|24:00)$/, 'Use whole or half hours');
const dateOnly = z.iso.date();
const startAt = z.iso.datetime().transform((value) => new Date(value));

const tutorProfile = z.object({
  name: text(2, 60),
  photo: httpsUrl.nullish().transform((v) => v || null),
  headline: text(10, 100),
  bio: text(80, 2000),
  videoUrl: z.string().regex(/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}/, 'Use a YouTube link').max(200).nullish().transform((v) => v || null),
  subjects: list(SUBJECTS, 4),
  levels: list(LEVELS, 5),
  languages: z.array(text(2, 30)).min(1).max(6),
  mode: z.enum(MODES),
  city: text(2, 60),
  hourlyRate: z.number().int().min(1).max(500),
  trial: z.object({ enabled: z.boolean(), price: z.number().int().min(0).max(100) }),
});

const availability = z.object({
  timezone: z.string().refine((zone) => IANAZone.isValidZone(zone), 'Unknown time zone'),
  weekly: z
    .array(
      z.object({ day: z.number().int().min(1).max(7), start: time, end: time })
        .refine((w) => w.start < w.end, 'End time must be after start time')
    )
    .max(28)
    .refine((windows) => {
      const sorted = [...windows].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
      return sorted.every((w, i) => i === 0 || sorted[i - 1].day !== w.day || sorted[i - 1].end <= w.start);
    }, 'Times on the same day must not overlap'),
  daysOff: z.array(dateOnly).max(60).transform((days) => [...new Set(days)].sort()),
});

const positiveInt = z.coerce.number().int().min(1);
const tutorSearch = z.object({
  q: z.string().trim().max(60).optional(),
  subject: z.enum(SUBJECTS).optional(),
  level: z.enum(LEVELS).optional(),
  mode: z.enum(['online', 'in-person']).optional(),
  city: z.string().trim().max(60).optional(),
  minPrice: positiveInt.max(500).optional(),
  maxPrice: positiveInt.max(500).optional(),
  day: positiveInt.max(7).optional(),
  time: z.enum(['morning', 'afternoon', 'evening']).optional(),
  trial: z.literal('1').optional(),
  sort: z.enum(SORTS).default('top'),
  page: positiveInt.max(500).default(1),
});

const lessonType = z.enum(['trial', 'regular']);
const slotQuery = z.object({
  from: startAt,
  to: startAt,
  type: lessonType.default('regular'),
}).refine((q) => q.to > q.from && q.to - q.from <= 32 * 24 * 60 * 60 * 1000, 'Choose a range of up to 32 days');

const optionalText = (max) => z.string().trim().max(max).default('');
const lessonRequest = z.object({
  tutor: text(1, 100),
  type: lessonType,
  startAt,
  phone: z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number'),
  note: optionalText(500),
});

const schemas = {
  tutorProfile, availability, tutorSearch, slotQuery, lessonRequest,
  accept: z.object({ meetingInfo: text(3, 300) }),
  reason: z.object({ reason: optionalText(300) }),
  requiredReason: z.object({ reason: text(3, 300) }),
  reschedule: z.object({ startAt }),
  review: z.object({ rating: z.number().int().min(1).max(5), text: text(10, 800) }),
  tutorStatus: z.object({ status: z.enum(['verified', 'rejected']) }),
  page: z.object({ page: positiveInt.max(500).default(1) }),
};

/** Returns cleaned input, or throws a readable 400 error. Unknown fields are dropped. */
function parse(name, input) {
  const result = schemas[name].safeParse(input ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join('.');
  throw new ApiError(400, 'invalid_input', field ? `${field}: ${issue.message}` : issue.message);
}

module.exports = { parse, SUBJECTS, LEVELS, MODES };
