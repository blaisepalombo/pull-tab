/**
 * "What are you drinking?" can send you to Scan (D-39). While this is set, a scan that finds a
 * drink opens the post composer for it instead of the drink's page. It's cleared when used or
 * when you leave the Scan tab, so a later ordinary scan opens the drink page as usual.
 */
let forPost = false;

export const postIntent = {
  start(): void {
    forPost = true;
  },
  /** True once, for the scan that should post. */
  take(): boolean {
    const was = forPost;
    forPost = false;
    return was;
  },
  clear(): void {
    forPost = false;
  },
  get active(): boolean {
    return forPost;
  },
};
