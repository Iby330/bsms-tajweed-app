// Server actions, answered locally. Same shapes as the real ones; nothing leaves the page.
const ok = async () => ({ error: null as string | null });
export const saveAnswer = ok;
export const submitHomework = ok;
export const createDraftSubmission = async () => "review-copy";
