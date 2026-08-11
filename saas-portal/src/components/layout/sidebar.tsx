"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { OrgSwitcher } from "./org-switcher"
import { useAuth } from "@/app/context/auth-context"
import { LayoutDashboard, MessageSquare, Key, Users, CreditCard, LifeBuoy, FileText, Settings, ShieldCheck, Database } from "lucide-react"

export function Sidebar() {
  const pathname = usePathname()
  const { user } = useAuth()

  const isGlobalAdmin = user?.globalRole === "SUPER_ADMIN"

  const customerRoutes = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard },
    { name: "Instances", href: "/instances", icon: MessageSquare },
    { name: "API Keys", href: "/api-keys", icon: Key },
    { name: "Team", href: "/team", icon: Users },
    { name: "Billing", href: "/billing", icon: CreditCard },
    { name: "Support", href: "/support", icon: LifeBuoy },
    { name: "Audit Logs", href: "/audit", icon: FileText },
  ]

  const adminRoutes = [
    { name: "Admin Dashboard", href: "/admin", icon: ShieldCheck },
    { name: "Organizations", href: "/admin/organizations", icon: Database },
    { name: "Global Instances", href: "/admin/instances", icon: MessageSquare },
    { name: "Payments", href: "/admin/payments", icon: CreditCard },
    { name: "Support Queue", href: "/admin/support", icon: LifeBuoy },
  ]

  return (
    <div className="flex h-screen w-64 flex-col border-r bg-card/50 px-4 py-6 text-card-foreground">
      <div className="mb-8 flex items-center px-2">
        <h1 className="text-xl font-bold tracking-tight text-primary">Converso Empire</h1>
      </div>

      <div className="mb-6">
        <OrgSwitcher />
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        <nav className="grid gap-1">
          <div className="px-2 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Workspace</div>
          {customerRoutes.map((route) => (
            <Link key={route.href} href={route.href}>
              <span
                className={cn(
                  "group flex items-center rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
                  pathname === route.href ? "bg-primary/10 text-primary hover:bg-primary/20" : "transparent"
                )}
              >
                <route.icon className={cn("mr-3 h-4 w-4", pathname === route.href ? "text-primary" : "text-muted-foreground")} />
                {route.name}
              </span>
            </Link>
          ))}

          {isGlobalAdmin && (
            <>
              <div className="mt-8 px-2 py-2 text-xs font-semibold text-destructive uppercase tracking-wider flex items-center">
                <ShieldCheck className="mr-2 h-3 w-3" /> System Administration
              </div>
              {adminRoutes.map((route) => (
                <Link key={route.href} href={route.href}>
                  <span
                    className={cn(
                      "group flex items-center rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
                      pathname === route.href || pathname.startsWith(route.href + '/') && route.href !== '/admin'
                        ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
                        : "transparent"
                    )}
                  >
                    <route.icon className={cn("mr-3 h-4 w-4", pathname === route.href ? "text-destructive" : "text-muted-foreground")} />
                    {route.name}
                  </span>
                </Link>
              ))}
            </>
          )}
        </nav>
      </div>

      <div className="mt-auto pt-4 border-t">
        <Link href="/settings">
          <span className="group flex items-center rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground">
            <Settings className="mr-3 h-4 w-4" />
            Profile Settings
          </span>
        </Link>
      </div>
    </div>
  )
}
