// Fictional sample data. Photos are stock portraits from Unsplash and are unrelated to the names.
const photo = (id) => `https://images.unsplash.com/photo-${id}?w=480&h=480&fit=crop&crop=faces&q=75`;

// name, photo, subjects, levels, languages, mode, city, hourlyRate, trial price (null = none), quality, reviews, schedule, headline, about
const rows = [
  ['Nadia Rahman', '1580489944761-15a19d654956', ['Mathematics', 'Physics'], ['Secondary', 'Higher secondary'], ['Bangla', 'English'], 'both', 'Dhaka', 14, 0, 4.95, 34, 'full', 'HSC maths and physics, explained until it clicks', 'I taught at a Dhaka college for nine years before going independent. Most students come to me saying they are "bad at maths"; usually one missed topic is causing all the trouble. In the first lesson we find that gap, then build a short plan around your exam date.'],
  ['Tanvir Hasan', '1492562080023-ab3db95bfbce', ['Programming', 'ICT'], ['Higher secondary', 'University', 'Adult'], ['Bangla', 'English'], 'online', 'Dhaka', 22, 0, 4.9, 28, 'evening', 'Learn JavaScript and React by building real projects', 'I work as a frontend developer and teach in the evenings. We write code from the first ten minutes. You will finish each month with a project you can show, and I review your code between lessons the way a colleague would.'],
  ['Farhana Akter', '1607746882042-944635dfe10e', ['English'], ['Secondary', 'University', 'Adult'], ['Bangla', 'English'], 'online', 'Chattogram', 16, 5, 4.9, 31, 'morning', 'IELTS speaking and writing with detailed feedback', 'I focus on the two IELTS papers people fear most. You will get marked essays with specific corrections, and speaking practice that feels like the real exam. Bring your target score and test date, and I will tell you honestly what is realistic.'],
  ['Imran Chowdhury', '1500648767791-00dcc994a43e', ['Physics', 'Mathematics'], ['Higher secondary', 'University'], ['Bangla', 'English'], 'both', 'Sylhet', 18, 0, 4.7, 19, 'evening', 'University admission physics, one concept at a time', 'My lessons start with a question from a past admission paper and work backwards to the idea behind it. That way every formula has a reason. I also share a weekly problem set with worked solutions.'],
  ['Sumaiya Islam', '1534528741775-53994a69daeb', ['Chemistry', 'Biology'], ['Secondary', 'Higher secondary'], ['Bangla', 'English'], 'both', 'Dhaka', 13, 0, 4.8, 24, 'full', 'Organic chemistry without memorising everything', 'Organic chemistry looks like a thousand facts, but it is really a few patterns. I teach the patterns with drawings and short quizzes. Students preparing for medical admission are very welcome.'],
  ['Arif Mahmud', '1633332755192-727a05c4013d', ['Mathematics', 'Economics'], ['University'], ['Bangla', 'English'], 'online', 'Rajshahi', 20, 0, 4.8, 15, 'evening', 'Statistics and calculus for economics students', 'I have a master\'s degree in economics and help first and second year students with the maths nobody warned them about. We use your own lecture notes and assignments, so the lessons fit your course.'],
  ['Maya Fernando', '1573497019940-1c28c88b4f3e', ['English', 'Art'], ['Primary', 'Secondary'], ['English', 'Sinhala'], 'online', 'Colombo', 15, 0, 5.0, 21, 'morning', 'Reading and creative writing for young learners', 'I spent fifteen years as a primary school teacher. We read together, talk about what we read, then write our own stories. Parents get a short note after every lesson about what went well and what to practise.'],
  ['Rezaul Karim', '1560250097-0b93528c311a', ['Accounting', 'Economics'], ['Higher secondary', 'University', 'Adult'], ['Bangla', 'English'], 'both', 'Dhaka', 25, null, 4.8, 17, 'weekend', 'Accounting taught by a practising accountant', 'I work in audit during the week and teach at weekends. You will learn with real, simplified company accounts rather than invented numbers. I am particularly useful for students who understand debits and credits but freeze at full statements.'],
  ['Priya Sen', '1531746020798-e6953c6e8e04', ['Music'], ['Primary', 'Secondary', 'Adult'], ['Bangla', 'English', 'Hindi'], 'online', 'Kolkata', 17, 0, 4.9, 13, 'evening', 'Vocal training for beginners, at your own pace', 'You do not need any experience, only a quiet room. We work on breathing, pitch and one song you actually like. I record short practice tracks for you after each lesson.'],
  ['David Okafor', '1566492031773-4f4e44671857', ['Programming', 'Mathematics'], ['University', 'Adult'], ['English'], 'online', 'Lagos', 28, 0, 4.9, 26, 'full', 'Python and data analysis for complete beginners', 'I have helped people from nursing, marketing and teaching write their first useful script. We use small datasets you care about. By lesson five most students are cleaning and charting their own data.'],
  ['Sadia Karim', '1614283233556-f35b0c801ef1', ['Bangla', 'English'], ['Primary', 'Secondary'], ['Bangla', 'English'], 'in-person', 'Dhaka', 9, 0, 4.7, 18, 'full', 'Bangla grammar and handwriting at home', 'I visit students in Dhanmondi, Mohammadpur and Lalmatia. Lessons are calm and structured: grammar first, then reading, then a short piece of writing. I am used to working with children who find it hard to sit still.'],
  ['Lucas Meyer', '1599566150163-29194dcaad36', ['Physics', 'Programming'], ['Higher secondary', 'University'], ['English', 'German'], 'online', 'Berlin', 32, 10, 4.8, 12, 'morning', 'Physics simulations that make mechanics visible', 'I combine physics with a little code. When you can change the mass of a planet and watch the orbit react, equations stop being abstract. No programming knowledge needed to begin.'],
  ['Tasnim Jahan', '1618835962148-cf177563c6c0', ['Biology', 'Chemistry'], ['Higher secondary'], ['Bangla', 'English'], 'online', 'Khulna', 12, 0, 4.9, 29, 'evening', 'Biology for medical admission, topic by topic', 'I am a final-year medical student and remember exactly how the admission test feels. We go through the syllabus with diagrams, memory aids and timed quizzes, and we track your weak chapters in a shared sheet.'],
  ['Kamal Uddin', '1507003211169-0a1dd7228f2d', ['Mathematics'], ['Primary', 'Secondary'], ['Bangla'], 'both', 'Cumilla', 8, 0, 4.6, 22, 'full', 'School maths made friendly for classes 5 to 10', 'I use objects, games and everyday money problems so that children see why maths matters. For older students I follow the national curriculum closely and prepare them for school exams.'],
  ['Elena Petrova', '1573496359142-b8d87734a5a2', ['Economics', 'Mathematics'], ['University'], ['English', 'Russian'], 'online', 'Tbilisi', 30, null, 4.7, 9, 'morning', 'Micro and macroeconomics with clear graphs', 'I taught seminars at university for six years. Lessons are built around drawing and explaining graphs yourself, because that is what examiners ask for. I give direct feedback and expect questions.'],
  ['Rafiq Ahmed', '1506794778202-cad84cf45f1d', ['ICT', 'Programming'], ['Secondary', 'Higher secondary'], ['Bangla', 'English'], 'both', 'Dhaka', 11, 0, 4.7, 16, 'weekend', 'HSC ICT: number systems, logic gates and C', 'The ICT syllabus is short but tricky. I have a clear order for teaching it, with a one-page summary for each chapter. We finish with full past papers under exam timing.'],
  ['Anika Tabassum', '1517841905240-472988babdf9', ['Art'], ['Primary', 'Secondary', 'Adult'], ['Bangla', 'English'], 'online', 'Dhaka', 13, 0, 4.9, 11, 'weekend', 'Drawing foundations: line, light and proportion', 'I am an illustrator. We begin with pencil and simple shapes, then move to portraits or digital painting depending on your goal. Send me a photo of anything you have drawn, however old.'],
  ['James Walker', '1519085360753-af0119f7cbe7', ['English'], ['University', 'Adult'], ['English'], 'online', 'Manchester', 27, 8, 4.6, 14, 'evening', 'Business English for meetings and interviews', 'I help professionals sound like themselves in English. We rehearse the meeting, interview or presentation you have coming up, then fix the few habits that make the biggest difference.'],
  ['Nusrat Jahan', '1551836022-d5d88e9218df', ['Accounting'], ['Higher secondary', 'University'], ['Bangla', 'English'], 'online', 'Dhaka', 15, 0, 4.8, 20, 'evening', 'HSC accounting with step-by-step solutions', 'I break every problem into the same five steps, so you always know where to begin. After each lesson you receive the full worked solution and three similar problems to try alone.'],
  ['Omar Faruk', '1589156280159-27698a70f29e', ['Bangla'], ['Higher secondary', 'University'], ['Bangla'], 'both', 'Rajshahi', 10, 0, 4.5, 8, 'morning', 'Bangla literature for university admission', 'We read closely and discuss, rather than memorise guide books. I help you form your own argument and support it with the text. Admission candidates also get weekly multiple-choice practice.'],
  ['Hannah Lee', '1438761681033-6461ffad8d80', ['Music', 'English'], ['Primary', 'Secondary'], ['English', 'Korean'], 'online', 'Seoul', 24, 0, 5.0, 10, 'morning', 'Piano for children, with lots of patience', 'I teach children from six years old. A keyboard at home is enough to start. We learn to read music through familiar songs and hold a small online recital twice a year.'],
  ['Shafiq Alam', '1628157588553-5eeea00af15c', ['Physics'], ['Secondary', 'Higher secondary'], ['Bangla', 'English'], 'in-person', 'Chattogram', 12, 0, 4.7, 13, 'evening', 'SSC and HSC physics with simple experiments', 'I bring small experiments to lessons: pendulums, circuits, lenses. Once you have seen it happen, the derivation is easier to remember. I teach in the GEC and Khulshi areas.'],
  ['Meera Nair', '1487412720507-e7ab37603c6f', ['Mathematics', 'Programming'], ['Secondary', 'University'], ['English', 'Hindi'], 'online', 'Kochi', 19, 0, 4.8, 23, 'full', 'Discrete maths and algorithms for CS students', 'If proofs feel like magic tricks, we can fix that. I explain the thinking before the notation and use small programs to test ideas. Good preparation for technical interviews too.'],
  ['Zubair Hossain', '1537368910025-700350fe46c7', ['Economics', 'Accounting'], ['Higher secondary'], ['Bangla', 'English'], 'both', 'Sylhet', 11, 0, 4.4, 6, 'weekend', 'Commerce subjects for HSC, with weekly tests', 'I run a simple routine: a lesson, a short test, and a review of every mistake. It is not glamorous, but it works. Parents can see the test results at any time.'],
];

const zones = { Colombo: 'Asia/Colombo', Kolkata: 'Asia/Kolkata', Kochi: 'Asia/Kolkata', Lagos: 'Africa/Lagos', Berlin: 'Europe/Berlin', Tbilisi: 'Asia/Tbilisi', Manchester: 'Europe/London', Seoul: 'Asia/Seoul' };
const days = (list, start, end) => list.map((day) => ({ day, start, end }));
const schedules = {
  full: [...days([1, 2, 3, 4, 7], '09:00', '12:00'), ...days([1, 2, 3, 4, 7], '15:00', '20:00'), ...days([6], '10:00', '14:00')],
  morning: days([1, 2, 3, 4, 5, 6], '08:00', '13:00'),
  evening: [...days([1, 2, 3, 4, 7], '17:00', '22:00'), ...days([6], '14:00', '20:00')],
  weekend: [...days([5, 6], '09:00', '13:00'), ...days([5, 6], '14:30', '20:00'), ...days([2, 4], '19:00', '22:00')],
};

const tutors = rows.map(([name, photoId, subjects, levels, languages, mode, city, hourlyRate, trial, quality, reviews, schedule, headline, bio]) => ({
  quality,
  reviews,
  profile: {
    name, photo: photo(photoId), headline, bio, videoUrl: null, subjects, levels, languages, mode, city, hourlyRate,
    trial: { enabled: trial !== null, price: trial || 0 },
    timezone: zones[city] || 'Asia/Dhaka',
    weekly: schedules[schedule],
  },
}));

const students = ['Ayesha S.', 'Rakib H.', 'Lamia T.', 'Fahim R.', 'Jannat A.', 'Sakib M.', 'Ritu D.', 'Nayeem K.', 'Sara B.', 'Tareq I.', 'Mim C.', 'Adnan P.', 'Oishi G.', 'Rohan V.', 'Emma W.', 'Hridoy N.', 'Puja L.', 'Samir Q.', 'Nabila F.', 'Daniel O.', 'Tania Z.', 'Asif J.', 'Kona U.', 'Yusuf E.'];

const comments = {
  5: [
    'Very clear explanations. I finally understand {subject} chapters I had given up on.',
    'Always prepared and on time. My marks in {subject} went up this term.',
    'My daughter looks forward to every lesson, which has never happened with {subject} before.',
    'Patient, friendly and honest about what I needed to work on.',
    'We solved real exam questions together and I felt ready on the day.',
    'Sends useful notes after each lesson. Great value.',
    'Answered every question without making me feel slow. Highly recommended for {subject}.',
    'The trial lesson alone cleared up two weeks of confusion.',
    'Explains the reason behind each step, not just the method.',
    'Kept me motivated for three months. Thank you!',
  ],
  4: [
    'Good lessons and clear examples. Sometimes we ran a little over time.',
    'Knows {subject} very well. I would have liked a bit more homework.',
    'Helpful and friendly. The first lesson was slow, but it got much better.',
    'Solid teaching with good structure. Evening times fill up quickly.',
  ],
  3: ['Good knowledge of {subject}, but the pace was a little fast for me.', 'The lesson was fine, though the connection dropped twice.'],
};

module.exports = { tutors, students, comments };
