import React, { useEffect, useState } from "react";

interface AppLocation {
  pathname: string;
  search: string;
  state: unknown;
}

const listeners = new Set<() => void>();

function readLocation(): AppLocation {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    state: window.history.state ?? undefined,
  };
}

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function push(to: string, state: unknown = null) {
  window.history.pushState(state, "", to);
  notify();
}

export function replace(to: string, state: unknown = null) {
  window.history.replaceState(state, "", to);
  notify();
}

export function useLocation(): AppLocation {
  const [location, setLocation] = useState(readLocation);
  useEffect(() => {
    const onChange = () => setLocation(readLocation());
    listeners.add(onChange);
    window.addEventListener("popstate", onChange);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("popstate", onChange);
    };
  }, []);
  return location;
}

export function matchesPrefix(pathname: string, prefix: string): boolean {
  if (prefix === "/") {
    return pathname === "/";
  }
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
};

export function Link({ to, onClick, ...rest }: LinkProps) {
  function handleClick(e: React.MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      (rest.target && rest.target !== "_self")
    ) {
      return;
    }
    e.preventDefault();
    push(to);
  }

  return <a href={to} onClick={handleClick} {...rest} />;
}

export function NavLink({ className, to, ...rest }: LinkProps) {
  const { pathname } = useLocation();
  const active = matchesPrefix(pathname, to);
  const combined = active
    ? `${className ? `${className} ` : ""}active`
    : className;
  return (
    <Link
      to={to}
      className={combined}
      aria-current={active ? "page" : undefined}
      {...rest}
    />
  );
}
