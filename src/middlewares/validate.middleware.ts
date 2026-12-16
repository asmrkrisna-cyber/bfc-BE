import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

/**
 * Middleware validasi schema Zod untuk request body pada Express.
 */
// Middleware validasi body request memakai skema Zod sebelum masuk ke controller (tolak 400 bila tidak sesuai)
export const validateBody =
  <T extends z.ZodTypeAny>(schema: T) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body ?? {});

    if (!parsed.success) {
      const flattened = z.flattenError(parsed.error);
      const firstIssue = parsed.error.issues[0]?.message || 'Input request tidak valid.';
      res.status(400).json({
        success: false,
        message: firstIssue,
        errors: flattened.fieldErrors,
      });
      return;
    }

    req.body = parsed.data;
    next();
  };
