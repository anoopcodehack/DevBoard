const extractUserId = (ref) => {
  if (!ref) return null;
  if (typeof ref === "object" && ref._id) return String(ref._id);
  return String(ref);
};

const canAccessTask = (task, userId) => {
  if (!task || !userId) return false;
  const uid = String(userId);
  return (
    extractUserId(task.owner) === uid ||
    extractUserId(task.assignee) === uid
  );
};

const emitToTaskUsers = (app, task, event, payload) => {
  const io = app?.get?.("io");
  if (!io || !task) return;

  const recipients = new Set(
    [extractUserId(task.owner), extractUserId(task.assignee)].filter(Boolean),
  );

  for (const uid of recipients) {
    io.to(`user:${uid}`).emit(event, payload);
  }
};

module.exports = { canAccessTask, emitToTaskUsers };
