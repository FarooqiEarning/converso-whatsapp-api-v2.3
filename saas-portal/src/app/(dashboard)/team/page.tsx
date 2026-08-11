"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { toast } from "sonner"
import { getInitials } from "@/lib/utils"
import { Users, UserPlus, Trash2 } from "lucide-react"
import type { TeamMember } from "@/types"

export default function TeamPage() {
  const { token, activeOrg, user } = useAuth()
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)

  const fetchMembers = async () => {
    if (!token || !activeOrg) return
    try {
      setLoading(true)
      const data = await apiClient.get<TeamMember[]>("/saas/orgs/members", token, activeOrg.id)
      setMembers(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load team members")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMembers()
  }, [token, activeOrg])

  const handleInvite = async () => {
    const email = prompt("Enter the email address of the person you want to invite:")
    if (!email) return

    try {
      await apiClient.post("/saas/orgs/invite", { email, roleName: "Operator" }, token, activeOrg?.id)
      toast.success("Invitation sent successfully")
      fetchMembers()
    } catch (error: any) {
      toast.error(error.message || "Failed to send invitation")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Team Members</h2>
          <p className="text-muted-foreground">
            Manage who has access to {activeOrg?.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleInvite}>
            <UserPlus className="mr-2 h-4 w-4" />
            Invite Member
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            People with access to this organization and their roles.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : members.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center border rounded-lg border-dashed">
              <Users className="h-10 w-10 text-muted-foreground mb-4" />
              <h3 className="font-semibold text-lg">No team members</h3>
              <p className="text-sm text-muted-foreground mb-4 max-w-sm">
                You are the only member of this organization. Invite others to collaborate.
              </p>
              <Button onClick={handleInvite} variant="outline">Invite a Member</Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8">
                          <AvatarFallback>{getInitials(member.user.name)}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span>{member.user.name} {member.user.id === user?.id && "(You)"}</span>
                          <span className="text-xs text-muted-foreground font-normal">{member.user.email}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{member.role.name}</TableCell>
                    <TableCell className="text-right">
                      {member.user.id !== user?.id && (
                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
