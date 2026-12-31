// The form calls router.refresh() after a hand-in; the page listens for this
// event and shows the form's own handed-in state.
const router = {
  refresh: () => window.dispatchEvent(new Event("review:refresh")),
  push: () => {}, replace: () => {}, back: () => {}, forward: () => {}, prefetch: () => {},
};
export const useRouter = () => router;
export const usePathname = () => "/homework";
export const useSearchParams = () => new URLSearchParams();
export const notFound = () => { throw new Error("not found"); };
