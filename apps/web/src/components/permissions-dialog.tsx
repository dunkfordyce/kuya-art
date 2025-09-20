'use client'

import { useState, useEffect } from 'react'
import { api } from '@/lib/trpc'
import { 
  X, 
  User, 
  Users, 
  Plus, 
  Trash2, 
  Shield, 
  Eye, 
  Edit, 
  Settings,
  Search
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface PermissionsDialogProps {
  objectId: string
  isOpen: boolean
  onClose: () => void
  onSave?: () => void
}

interface UserPermission {
  id: string
  name: string
  email: string
  permissions: string[]
}

interface GroupPermission {
  id: string
  name: string
  permissions: string[]
}

export function PermissionsDialog({ 
  objectId, 
  isOpen, 
  onClose, 
  onSave 
}: PermissionsDialogProps) {
  const [activeTab, setActiveTab] = useState<'users' | 'groups' | 'visibility'>('users')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedUsers, setSelectedUsers] = useState<UserPermission[]>([])
  const [selectedGroups, setSelectedGroups] = useState<GroupPermission[]>([])
  const [visibility, setVisibility] = useState<'PRIVATE' | 'UNLISTED' | 'PUBLIC'>('PRIVATE')
  const [isSaving, setIsSaving] = useState(false)

  // Fetch object details
  const { data: object, refetch } = api.objects.getById.useQuery(
    { id: objectId },
    { enabled: isOpen && !!objectId }
  )

  // Fetch all users for search
  const { data: usersData } = api.users.getAll.useQuery(
    { 
      q: searchQuery,
      page: 1,
      limit: 20
    },
    { enabled: isOpen && activeTab === 'users' && searchQuery.length > 0 }
  )

  // Fetch all groups
  const { data: groupsData } = api.groups.getAll.useQuery(
    { 
      page: 1,
      limit: 50
    },
    { enabled: isOpen && activeTab === 'groups' }
  )

  // Update permissions mutation
  const updatePermissionsMutation = api.objects.updatePermissions.useMutation({
    onSuccess: () => {
      refetch()
      onSave?.()
      onClose()
    },
    onError: (error) => {
      console.error('Failed to update permissions:', error)
    }
  })

  useEffect(() => {
    if (object) {
      setVisibility(object.visibility)
      // TODO: Load existing user and group permissions
    }
  }, [object])

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await updatePermissionsMutation.mutateAsync({
        objectId,
        visibility,
        allowedUserIds: selectedUsers.map(u => u.id),
        allowedGroupIds: selectedGroups.map(g => g.id),
      })
    } catch (error) {
      console.error('Error updating permissions:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleUserSelect = (user: any) => {
    const userPermission: UserPermission = {
      id: user.id,
      name: user.name || user.email,
      email: user.email,
      permissions: ['read'] // Default permission
    }
    setSelectedUsers(prev => [...prev, userPermission])
    setSearchQuery('')
  }

  const handleUserRemove = (userId: string) => {
    setSelectedUsers(prev => prev.filter(u => u.id !== userId))
  }

  const handleGroupSelect = (group: any) => {
    const groupPermission: GroupPermission = {
      id: group.id,
      name: group.name,
      permissions: ['read'] // Default permission
    }
    setSelectedGroups(prev => [...prev, groupPermission])
  }

  const handleGroupRemove = (groupId: string) => {
    setSelectedGroups(prev => prev.filter(g => g.id !== groupId))
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-blue-600" />
            <h2 className="text-xl font-semibold">Object Permissions</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-md"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200">
          <nav className="flex">
            {[
              { id: 'users', label: 'Users', icon: User },
              { id: 'groups', label: 'Groups', icon: Users },
              { id: 'visibility', label: 'Visibility', icon: Eye },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 px-6 py-3 font-medium text-sm border-b-2",
                  activeTab === tab.id
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                )}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh]">
          {activeTab === 'users' && (
            <div className="space-y-6">
              {/* User Search */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Add Users
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                  <input
                    type="text"
                    placeholder="Search users by name or email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                {/* Search Results */}
                {searchQuery && usersData?.users && (
                  <div className="mt-2 border border-gray-200 rounded-md max-h-40 overflow-y-auto">
                    {usersData.users.map((user) => (
                      <button
                        key={user.id}
                        onClick={() => handleUserSelect(user)}
                        className="w-full text-left px-3 py-2 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                          <User className="h-4 w-4 text-gray-600" />
                        </div>
                        <div>
                          <div className="font-medium">{user.name || user.email}</div>
                          {user.name && <div className="text-sm text-gray-500">{user.email}</div>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Users */}
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-3">Selected Users</h3>
                {selectedUsers.length > 0 ? (
                  <div className="space-y-2">
                    {selectedUsers.map((user) => (
                      <div
                        key={user.id}
                        className="flex items-center justify-between p-3 border border-gray-200 rounded-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                            <User className="h-4 w-4 text-gray-600" />
                          </div>
                          <div>
                            <div className="font-medium">{user.name}</div>
                            <div className="text-sm text-gray-500">{user.email}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={user.permissions[0] || 'read'}
                            onChange={(e) => {
                              setSelectedUsers(prev => 
                                prev.map(u => 
                                  u.id === user.id 
                                    ? { ...u, permissions: [e.target.value] }
                                    : u
                                )
                              )
                            }}
                            className="text-sm border border-gray-300 rounded px-2 py-1"
                          >
                            <option value="read">Read</option>
                            <option value="write">Write</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            onClick={() => handleUserRemove(user.id)}
                            className="p-1 hover:bg-gray-100 rounded"
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No users selected</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'groups' && (
            <div className="space-y-6">
              {/* Available Groups */}
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-3">Available Groups</h3>
                {groupsData?.groups && groupsData.groups.length > 0 ? (
                  <div className="space-y-2">
                    {groupsData.groups.map((group) => {
                      const isSelected = selectedGroups.some(g => g.id === group.id)
                      return (
                        <div
                          key={group.id}
                          className={cn(
                            "flex items-center justify-between p-3 border rounded-md cursor-pointer",
                            isSelected 
                              ? "border-blue-500 bg-blue-50" 
                              : "border-gray-200 hover:border-gray-300"
                          )}
                          onClick={() => isSelected ? handleGroupRemove(group.id) : handleGroupSelect(group)}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                              <Users className="h-4 w-4 text-gray-600" />
                            </div>
                            <div>
                              <div className="font-medium">{group.name}</div>
                              <div className="text-sm text-gray-500">{group.description}</div>
                            </div>
                          </div>
                          {isSelected && (
                            <div className="flex items-center gap-2">
                              <select
                                value={selectedGroups.find(g => g.id === group.id)?.permissions[0] || 'read'}
                                onChange={(e) => {
                                  setSelectedGroups(prev => 
                                    prev.map(g => 
                                      g.id === group.id 
                                        ? { ...g, permissions: [e.target.value] }
                                        : g
                                    )
                                  )
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="text-sm border border-gray-300 rounded px-2 py-1"
                              >
                                <option value="read">Read</option>
                                <option value="write">Write</option>
                                <option value="admin">Admin</option>
                              </select>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No groups available</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'visibility' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-3">Object Visibility</h3>
                <div className="space-y-3">
                  {[
                    { 
                      value: 'PRIVATE', 
                      label: 'Private', 
                      description: 'Only you and explicitly granted users can see this object',
                      icon: Eye
                    },
                    { 
                      value: 'UNLISTED', 
                      label: 'Unlisted', 
                      description: 'Anyone with the link can see this object, but it won\'t appear in search results',
                      icon: Eye
                    },
                    { 
                      value: 'PUBLIC', 
                      label: 'Public', 
                      description: 'Anyone can see this object and it will appear in search results',
                      icon: Eye
                    },
                  ].map((option) => (
                    <label
                      key={option.value}
                      className={cn(
                        "flex items-start gap-3 p-4 border rounded-lg cursor-pointer",
                        visibility === option.value
                          ? "border-blue-500 bg-blue-50"
                          : "border-gray-200 hover:border-gray-300"
                      )}
                    >
                      <input
                        type="radio"
                        name="visibility"
                        value={option.value}
                        checked={visibility === option.value}
                        onChange={(e) => setVisibility(e.target.value as any)}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <div className="font-medium">{option.label}</div>
                        <div className="text-sm text-gray-600">{option.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-md font-medium",
              isSaving
                ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                : "bg-blue-600 text-white hover:bg-blue-700"
            )}
          >
            {isSaving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Saving...
              </>
            ) : (
              <>
                <Settings className="h-4 w-4" />
                Save Permissions
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
