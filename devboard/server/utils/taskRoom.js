const Project = require("../models/Project");

const extractUserId = (ref) => {
  if (!ref) return null;
  if (typeof ref === "object" && ref._id) return String(ref._id);
  return String(ref);
};

const canAccessTask = async (task, userId) => {
  if (!task || !userId) return false;
  const uid = String(userId);
  if (extractUserId(task.owner) === uid || extractUserId(task.assignee) === uid) {
    return true;
  }
  const projectId = extractUserId(task.project);
  if (!projectId) return false;
  const member = await Project.exists({
    _id: projectId,
    $or: [{ owner: uid }, { "members.user": uid }],
  });
  return Boolean(member);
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

  const projectId = extractUserId(task.project);
  if (projectId) {
    io.to(`project:${projectId}`).emit(event, payload);
  }
};

module.exports = { canAccessTask, emitToTaskUsers };
