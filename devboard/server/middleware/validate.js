const { z } = require("zod");

const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body || {});
  if (!result.success) {
    const issue = result.error.issues[0];
    return res.status(400).json({
      message: issue?.message || "Invalid request payload",
      errors: result.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
  }
  req.validatedBody = result.data;
  return next();
};

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const taskCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Task title is required").max(200),
    status: z.string().trim().optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    project: z.string().trim().nullable().optional(),
  })
  .passthrough();

const projectCreateSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(80),
  description: z.string().trim().max(300).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-f]{3,8}$/i, "Color must be a hex color")
    .optional(),
});

module.exports = {
  validateBody,
  registerSchema,
  loginSchema,
  taskCreateSchema,
  projectCreateSchema,
};
