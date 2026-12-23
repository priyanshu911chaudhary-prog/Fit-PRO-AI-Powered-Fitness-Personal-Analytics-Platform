"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, CalendarCheck, Droplet, Dumbbell, LayoutDashboard, LogOut, Menu, Scale, Trophy, User, Utensils } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { FitProLogo } from "@/components/brand/fit-pro-logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { InstallAppButton } from "@/components/install-app-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const PRIMARY_LINKS = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Workouts", href: "/workout", icon: Dumbbell },
  { name: "Meals", href: "/meal", icon: Utensils },
  { name: "Water", href: "/water", icon: Droplet },
  { name: "AI Coach", href: "/coach", icon: Bot },
];

const NAV_ITEMS = [
  ...PRIMARY_LINKS,
  { name: "Plans", href: "/plans", icon: CalendarCheck },
  { name: "Biometrics", href: "/bmi", icon: Scale },
  { name: "Leaderboard", href: "/leaderboard", icon: Trophy },
  { name: "Profile", href: "/profile", icon: User },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className={`site-header${isAuthenticated ? " journal-header" : ""}`}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="nav-frame">
        <Link href={isAuthenticated ? "/dashboard" : "/"} className="wordmark" aria-label="fit-PRO home">
          <FitProLogo size={32} />fit-PRO
        </Link>
        <div className="nav-actions">
          {(pathname === "/" || isAuthenticated) && <InstallAppButton />}
          <ThemeToggle />
          {isAuthenticated && user ? <>
            <NotificationBell />
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger className="journal-menu-trigger" render={<Button variant="outline" size="icon" aria-label="Open navigation menu" />}>
                <Menu />
              </SheetTrigger>
              <SheetContent className="overflow-y-auto">
                <SheetHeader className="pr-14"><SheetTitle className="wrap-anywhere">{user.fullName || user.name || "Your account"}</SheetTitle></SheetHeader>
                <nav className="drawer-nav" aria-label="Account navigation">
                  {NAV_ITEMS.map(({ name, href, icon: Icon }) => (
                    <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} onClick={() => setOpen(false)}>
                      <Icon size={18} />{name}
                    </Link>
                  ))}
                  <Button variant="outline" onClick={() => { setOpen(false); void logout(); }}>Sign out</Button>
                </nav>
              </SheetContent>
            </Sheet>
          </> : !isLoading && <>
            {pathname !== "/login" && <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Sign in</Link>}
            {pathname !== "/register" && <Link href="/register" className={buttonVariants({ size: "sm" })}>Get started</Link>}
          </>}
        </div>
      </div>
      {isAuthenticated && <>
        <aside className="journal-rail">
          <Link href="/dashboard" className="wordmark" aria-label="fit-PRO home"><FitProLogo size={33} />fit-PRO</Link>
          <nav aria-label="Main navigation" className="rail-links">
            {NAV_ITEMS.map(({ name, href, icon: Icon }) => (
              <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
                <Icon size={19} aria-hidden="true" />{name}
              </Link>
            ))}
          </nav>
          <Button variant="ghost" className="mt-auto justify-start" onClick={() => void logout()}>
            <LogOut size={18} aria-hidden="true" />Sign out
          </Button>
        </aside>
        <nav className="journal-mobile-nav" aria-label="Main navigation">
          {PRIMARY_LINKS.map(({ name, href, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
              <Icon size={19} aria-hidden="true" />{href === "/dashboard" ? "Today" : href === "/coach" ? "Coach" : name}
            </Link>
          ))}
        </nav>
      </>}
    </header>
  );
}
