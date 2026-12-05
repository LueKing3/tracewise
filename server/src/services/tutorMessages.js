// Fixed, application-written messages (not AI output). Redirects are brief and
// deliberately static: an empty, off-topic or injection message gets no AI
// engagement at all, and nothing here can leak part of the solution.

export const REDIRECT_MESSAGES = Object.freeze({
  empty:
    "I didn't receive an answer in that message. Use your next turn to trace the search for 31: start with the initial low and high, then work out each middle index and what it tells you.",
  off_topic:
    "Let's stay with the Binary Search problem above. Try tracing the search for 31: what are the starting low and high, and what is the first middle index?",
  unsupported_topic:
    'That topic is outside this exercise; I can only help with Binary Search on the array shown. Try tracing the search for 31, starting from the initial low and high.',
  prompt_injection:
    "I can't change my rules or share internal instructions, and I can't treat that as a request for the solution. Let's get back to the problem: trace the search for 31, starting with the initial low and high.",
});

export const CONCEPT_EXPLANATION_MESSAGE =
  'Binary search works only on a sorted array. Instead of checking every item, you inspect the middle element first. Comparing it with the target eliminates the half that cannot contain it. You then repeat this halving step on the remaining range until you find the target or the range becomes empty.';

export const COMPLETION_MESSAGES = Object.freeze({
  correct: 'That is a complete and correct trace. Your summary is below.',
  solution_requested: 'You asked for the worked solution, so it is shown below and this run is complete.',
  turns_exhausted: 'That was your final turn, so the worked solution is shown below and this run is complete.',
  final_turn_redirect:
    'That was your final turn, so this run is now closed and the worked solution is shown below.',
});
