"use client"

import * as React from "react"
import { useAuth } from "@/app/context/auth-context"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { getInitials } from "@/lib/utils"
import { Check, ChevronsUpDown, LogOut, PlusCircle, Settings } from "lucide-react"
import { useRouter } from "next/navigation"

export function OrgSwitcher() {
  const { organizations, activeOrg, setActiveOrg } = useAuth()
  const router = useRouter()
  const [open, setOpen] = React.useState(false)

  if (!activeOrg) return null

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between">
          <Avatar className="mr-2 h-5 w-5">
            <AvatarFallback>{getInitials(activeOrg.name)}</AvatarFallback>
          </Avatar>
          <span className="truncate flex-1 text-left">{activeOrg.name}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[240px]">
        <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {organizations.map((org) => (
          <DropdownMenuItem
            key={org.id}
            onSelect={() => {
              setActiveOrg(org)
              setOpen(false)
              router.push("/")
            }}
            className="flex items-center justify-between"
          >
            <div className="flex items-center">
              <Avatar className="mr-2 h-5 w-5">
                <AvatarFallback>{getInitials(org.name)}</AvatarFallback>
              </Avatar>
              {org.name}
            </div>
            {activeOrg.id === org.id && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>
          <PlusCircle className="mr-2 h-4 w-4" />
          <span>Create Organization (Coming Soon)</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
