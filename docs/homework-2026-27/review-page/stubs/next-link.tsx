import type { ComponentProps } from "react";
/** Looks like the app's link, goes nowhere: a frame must not navigate. */
export default function Link({ href: _href, prefetch: _p, ...rest }: ComponentProps<"a"> & { prefetch?: unknown }) {
  return <a {...rest} href="#" onClick={(e) => e.preventDefault()} />;
}
