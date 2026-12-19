export interface CodeSnippet {
  _id?: string;
  language: "javascript" | "typescript" | "python" | "bash" | "sql" | "json" | "css" | "html" | string;
  code: string;
}

export interface Subtask {
  _id?: string;
  text: string;
  done: boolean;
}

export interface ContextSnapshot {
  branch?: string;
  repo?: string;
  dirtyFiles?: string[];
  lastError?: string;
  nextStep?: string;
  pausedAt?: string | null;
}

export interface Task {
  _id: string;
  title: string;
  description?: string;
  notes?: string;
  status: "backlog" | "inprogress" | "review" | "done" | string;
  previousStatus?: string | null;
  priority: "low" | "medium" | "high";
  tags?: string[];
  snippets?: CodeSnippet[];
  subtasks?: Subtask[];
  dueDate?: string;
  taskType?: "general" | "dsa" | "lab" | "exam";
  pattern?: string;
  complexity?: string;
  problemUrl?: string;
  revisionAt?: string | null;
  revisionIntervalDays?: number;
  estimate?: string;
  pomodoroCount?: number;
  project?: string | null;
  contextSnapshot?: ContextSnapshot | null;
  isPublic?: boolean;
  shareId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectMember {
  user: string | { _id: string; name: string; email?: string };
  role: "owner" | "member";
  joinedAt?: string;
}

export interface Project {
  _id: string;
  name: string;
  description?: string;
  color?: string;
  owner: string | { _id: string; name: string; email?: string };
  members: ProjectMember[];
  inviteCode: string;
  createdAt?: string;
}

export interface UserSession {
  _id: string;
  name: string;
  email: string;
  token: string;
  githubUsername?: string;
  headline?: string;
  bio?: string;
  college?: string;
  branch?: string;
  graduationYear?: string;
  skills?: string[];
  leetcodeUsername?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  webhookUrl?: string;
  apiTokenPrefix?: string;
}
