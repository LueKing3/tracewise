// Validation for HTTP request bodies. strictObject rejects unknown fields, so a
// client that tries to send its own turn/hint counters gets a 400, not a shrug.

import { z } from 'zod';

export const turnRequestSchema = z
  .strictObject({
    action: z.enum(['submit', 'show_solution']).default('submit'),
    message: z.string().optional(),
  })
  .refine((value) => value.action !== 'submit' || typeof value.message === 'string', {
    message: 'message is required (a string, which may be empty) when action is "submit".',
    path: ['message'],
  });
