'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/trpc'
import { 
  ArrowLeft, 
  Plus, 
  Save, 
  Trash2, 
  Edit, 
  Eye, 
  Settings,
  Database,
  FileText,
  Type,
  Hash,
  Calendar,
  MapPin,
  Palette,
  Layers
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SchemaField {
  id: string
  name: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'multiselect' | 'boolean' | 'url' | 'email'
  label: string
  description?: string
  required: boolean
  options?: string[]
  defaultValue?: any
  validation?: {
    min?: number
    max?: number
    pattern?: string
  }
}

interface ObjectTypeSchema {
  id: string
  name: string
  label: string
  description?: string
  fields: SchemaField[]
  icon?: string
  color?: string
}

export default function SchemaEditorPage() {
  const router = useRouter()
  const [schemas, setSchemas] = useState<ObjectTypeSchema[]>([])
  const [selectedSchema, setSelectedSchema] = useState<ObjectTypeSchema | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showAddField, setShowAddField] = useState(false)
  const [editingField, setEditingField] = useState<SchemaField | null>(null)

  // Fetch schemas
  const { data: schemasData, refetch } = api.admin.getSchemas.useQuery()

  useEffect(() => {
    if (schemasData) {
      setSchemas(schemasData)
    }
  }, [schemasData])

  const fieldTypes = [
    { value: 'text', label: 'Text', icon: Type },
    { value: 'textarea', label: 'Text Area', icon: FileText },
    { value: 'number', label: 'Number', icon: Hash },
    { value: 'date', label: 'Date', icon: Calendar },
    { value: 'select', label: 'Select', icon: Settings },
    { value: 'multiselect', label: 'Multi Select', icon: Settings },
    { value: 'boolean', label: 'Boolean', icon: Settings },
    { value: 'url', label: 'URL', icon: Type },
    { value: 'email', label: 'Email', icon: Type },
  ]

  const defaultFields: SchemaField[] = [
    {
      id: 'title',
      name: 'title',
      type: 'text',
      label: 'Title',
      required: true,
    },
    {
      id: 'summary',
      name: 'summary',
      type: 'textarea',
      label: 'Summary',
      required: false,
    },
    {
      id: 'year',
      name: 'year',
      type: 'number',
      label: 'Year',
      required: false,
      validation: { min: 1000, max: new Date().getFullYear() + 10 }
    },
    {
      id: 'location',
      name: 'location',
      type: 'text',
      label: 'Location',
      required: false,
    },
    {
      id: 'medium',
      name: 'medium',
      type: 'text',
      label: 'Medium',
      required: false,
    },
    {
      id: 'style',
      name: 'style',
      type: 'text',
      label: 'Style',
      required: false,
    },
  ]

  const handleCreateSchema = () => {
    const newSchema: ObjectTypeSchema = {
      id: `schema_${Date.now()}`,
      name: 'new_schema',
      label: 'New Schema',
      description: '',
      fields: [...defaultFields],
      icon: 'Database',
      color: '#3b82f6'
    }
    setSchemas(prev => [...prev, newSchema])
    setSelectedSchema(newSchema)
    setIsEditing(true)
  }

  const handleSaveSchema = async () => {
    if (!selectedSchema) return

    setIsSaving(true)
    try {
      // TODO: Implement save schema API call
      await new Promise(resolve => setTimeout(resolve, 1000)) // Simulate API call
      refetch()
      setIsEditing(false)
    } catch (error) {
      console.error('Error saving schema:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteSchema = async (schemaId: string) => {
    if (!confirm('Are you sure you want to delete this schema?')) return

    try {
      // TODO: Implement delete schema API call
      setSchemas(prev => prev.filter(s => s.id !== schemaId))
      if (selectedSchema?.id === schemaId) {
        setSelectedSchema(null)
      }
    } catch (error) {
      console.error('Error deleting schema:', error)
    }
  }

  const handleAddField = () => {
    const newField: SchemaField = {
      id: `field_${Date.now()}`,
      name: 'new_field',
      type: 'text',
      label: 'New Field',
      required: false,
    }
    
    if (selectedSchema) {
      const updatedSchema = {
        ...selectedSchema,
        fields: [...selectedSchema.fields, newField]
      }
      setSelectedSchema(updatedSchema)
      setSchemas(prev => prev.map(s => s.id === selectedSchema.id ? updatedSchema : s))
      setEditingField(newField)
    }
  }

  const handleUpdateField = (fieldId: string, updates: Partial<SchemaField>) => {
    if (!selectedSchema) return

    const updatedSchema = {
      ...selectedSchema,
      fields: selectedSchema.fields.map(f => 
        f.id === fieldId ? { ...f, ...updates } : f
      )
    }
    setSelectedSchema(updatedSchema)
    setSchemas(prev => prev.map(s => s.id === selectedSchema.id ? updatedSchema : s))
  }

  const handleDeleteField = (fieldId: string) => {
    if (!selectedSchema) return

    const updatedSchema = {
      ...selectedSchema,
      fields: selectedSchema.fields.filter(f => f.id !== fieldId)
    }
    setSelectedSchema(updatedSchema)
    setSchemas(prev => prev.map(s => s.id === selectedSchema.id ? updatedSchema : s))
  }

  const getFieldIcon = (type: string) => {
    const fieldType = fieldTypes.find(ft => ft.value === type)
    return fieldType?.icon || Type
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-4 mb-4">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-gray-100 rounded-md"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold">Schema Editor</h1>
            <p className="text-gray-600 mt-1">Manage object type schemas and field definitions</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCreateSchema}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              New Schema
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Schemas List */}
        <div className="lg:col-span-1">
          <h2 className="text-xl font-semibold mb-4">Object Types</h2>
          <div className="space-y-2">
            {schemas.map((schema) => (
              <div
                key={schema.id}
                onClick={() => setSelectedSchema(schema)}
                className={cn(
                  "p-4 border rounded-lg cursor-pointer transition-all",
                  selectedSchema?.id === schema.id
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300 hover:shadow-md"
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Database className="h-5 w-5 text-gray-600" />
                    <h3 className="font-semibold">{schema.label}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsEditing(true)
                      }}
                      className="p-1 hover:bg-gray-200 rounded"
                    >
                      <Edit className="h-4 w-4 text-gray-600" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteSchema(schema.id)
                      }}
                      className="p-1 hover:bg-gray-200 rounded"
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-gray-600 mb-2">{schema.description}</p>
                <div className="text-sm text-gray-500">
                  {schema.fields.length} fields
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Schema Editor */}
        <div className="lg:col-span-2">
          {selectedSchema ? (
            <div className="space-y-6">
              {/* Schema Info */}
              <div className="border border-gray-200 rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-semibold">Schema Details</h2>
                  {isEditing && (
                    <button
                      onClick={handleSaveSchema}
                      disabled={isSaving}
                      className={cn(
                        "flex items-center gap-2 px-4 py-2 rounded-md font-medium",
                        isSaving
                          ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                          : "bg-green-600 text-white hover:bg-green-700"
                      )}
                    >
                      {isSaving ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          Save Schema
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={selectedSchema.name}
                      onChange={(e) => {
                        const updated = { ...selectedSchema, name: e.target.value }
                        setSelectedSchema(updated)
                        setSchemas(prev => prev.map(s => s.id === selectedSchema.id ? updated : s))
                      }}
                      disabled={!isEditing}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Label
                    </label>
                    <input
                      type="text"
                      value={selectedSchema.label}
                      onChange={(e) => {
                        const updated = { ...selectedSchema, label: e.target.value }
                        setSelectedSchema(updated)
                        setSchemas(prev => prev.map(s => s.id === selectedSchema.id ? updated : s))
                      }}
                      disabled={!isEditing}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    value={selectedSchema.description || ''}
                    onChange={(e) => {
                      const updated = { ...selectedSchema, description: e.target.value }
                      setSelectedSchema(updated)
                      setSchemas(prev => prev.map(s => s.id === selectedSchema.id ? updated : s))
                    }}
                    disabled={!isEditing}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
                  />
                </div>
              </div>

              {/* Fields */}
              <div className="border border-gray-200 rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Fields</h3>
                  {isEditing && (
                    <button
                      onClick={handleAddField}
                      className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" />
                      Add Field
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {selectedSchema.fields.map((field) => {
                    const FieldIcon = getFieldIcon(field.type)
                    return (
                      <div
                        key={field.id}
                        className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg"
                      >
                        <FieldIcon className="h-5 w-5 text-gray-600 flex-shrink-0" />
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{field.label}</span>
                            <span className="text-sm text-gray-500">({field.name})</span>
                            {field.required && (
                              <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded">
                                Required
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">
                            {fieldTypes.find(ft => ft.value === field.type)?.label}
                            {field.description && ` • ${field.description}`}
                          </div>
                        </div>
                        {isEditing && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => setEditingField(field)}
                              className="p-1 hover:bg-gray-200 rounded"
                            >
                              <Edit className="h-4 w-4 text-gray-600" />
                            </button>
                            <button
                              onClick={() => handleDeleteField(field.id)}
                              className="p-1 hover:bg-gray-200 rounded"
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <Database className="h-12 w-12 mx-auto" />
              </div>
              <h3 className="text-lg font-semibold text-gray-600 mb-2">No schema selected</h3>
              <p className="text-gray-500">
                Select a schema from the list to view and edit its details.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Field Editor Modal */}
      {editingField && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold">Edit Field</h2>
              <button
                onClick={() => setEditingField(null)}
                className="p-2 hover:bg-gray-100 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto max-h-[60vh]">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Field Name
                    </label>
                    <input
                      type="text"
                      value={editingField.name}
                      onChange={(e) => setEditingField({ ...editingField, name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Field Type
                    </label>
                    <select
                      value={editingField.type}
                      onChange={(e) => setEditingField({ ...editingField, type: e.target.value as any })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      {fieldTypes.map(type => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Label
                  </label>
                  <input
                    type="text"
                    value={editingField.label}
                    onChange={(e) => setEditingField({ ...editingField, label: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    value={editingField.description || ''}
                    onChange={(e) => setEditingField({ ...editingField, description: e.target.value })}
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editingField.required}
                      onChange={(e) => setEditingField({ ...editingField, required: e.target.checked })}
                      className="rounded"
                    />
                    <span className="text-sm font-medium text-gray-700">Required</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-200">
              <button
                onClick={() => setEditingField(null)}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (editingField) {
                    handleUpdateField(editingField.id, editingField)
                    setEditingField(null)
                  }
                }}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Save Field
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
