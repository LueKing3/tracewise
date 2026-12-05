// Hackathon interaction rules. They are fixed on purpose and are NOT environment
// variables, so a deployment can never loosen them by accident.

export const MAX_TURNS = 3;
export const MAX_HINTS = 2;
export const MAX_CLARIFICATIONS = 1;

// Longest learner message accepted (characters). The reference answer is ~700.
export const MAX_MESSAGE_LENGTH = 2000;

// Express JSON body limit. Comfortably above MAX_MESSAGE_LENGTH.
export const MAX_JSON_BODY = '16kb';
