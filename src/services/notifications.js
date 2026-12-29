function createNotificationService(db, now) {
  const notifications = db.collection('notifications');

  return {
    send: (userId, text, link) => notifications.insertOne({ userId, text, link, read: false, createdAt: now() }),

    async list(userId) {
      const [items, unread] = await Promise.all([
        notifications.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(20).toArray(),
        notifications.countDocuments({ userId, read: false }),
      ]);
      return { unread, items: items.map(({ _id, text, link, read, createdAt }) => ({ id: String(_id), text, link, read, createdAt })) };
    },

    markRead: (userId) => notifications.updateMany({ userId, read: false }, { $set: { read: true } }),
  };
}

module.exports = { createNotificationService };
