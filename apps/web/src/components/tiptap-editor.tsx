'use client'

import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import { Mention } from '@tiptap/extension-mention'
import { Suggestion } from '@tiptap/suggestion'
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/trpc'
import { cn } from '@/lib/utils'

interface TiptapEditorProps {
  content?: string
  onChange?: (content: string) => void
  placeholder?: string
  className?: string
  editable?: boolean
}

interface ObjectSuggestion {
  id: string
  title: string
  slug: string
  type: string
}

// Custom suggestion component for [[link]] autocomplete
const ObjectSuggestionComponent = ({ 
  items, 
  command 
}: { 
  items: ObjectSuggestion[]
  command: (item: ObjectSuggestion) => void 
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0)

  const selectItem = useCallback((index: number) => {
    const item = items[index]
    if (item) {
      command(item)
    }
  }, [command, items])

  useEffect(() => {
    const navigationKeys = ['ArrowUp', 'ArrowDown', 'Enter']
    const onKeyDown = (e: KeyboardEvent) => {
      if (navigationKeys.includes(e.key)) {
        e.preventDefault()
        if (e.key === 'ArrowUp') {
          setSelectedIndex((selectedIndex + items.length - 1) % items.length)
          return true
        }
        if (e.key === 'ArrowDown') {
          setSelectedIndex((selectedIndex + 1) % items.length)
          return true
        }
        if (e.key === 'Enter') {
          selectItem(selectedIndex)
          return true
        }
        return false
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [items, selectedIndex, selectItem])

  useEffect(() => {
    setSelectedIndex(0)
  }, [items])

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto min-w-64">
      {items.length ? (
        items.map((item, index) => (
          <button
            key={item.id}
            className={cn(
              "w-full text-left px-3 py-2 hover:bg-gray-100 flex items-center gap-2",
              index === selectedIndex && "bg-blue-50 text-blue-600"
            )}
            onClick={() => selectItem(index)}
          >
            <div className="flex-1">
              <div className="font-medium">{item.title}</div>
              <div className="text-sm text-gray-500">
                {item.type} • {item.slug}
              </div>
            </div>
          </button>
        ))
      ) : (
        <div className="px-3 py-2 text-gray-500">No objects found</div>
      )}
    </div>
  )
}

export function TiptapEditor({ 
  content = '', 
  onChange, 
  placeholder = 'Start typing...',
  className,
  editable = true 
}: TiptapEditorProps) {
  const [searchTerm, setSearchTerm] = useState('')
  
  // Search for objects to suggest
  const { data: searchResults = [] } = api.search.objects.useQuery(
    {
      q: searchTerm,
      limit: 10,
      page: 1,
    },
    {
      enabled: searchTerm.length > 0,
      select: (data) => data.results.map(obj => ({
        id: obj.id,
        title: obj.title,
        slug: obj.slug,
        type: obj.type,
      }))
    }
  )

  const suggestion = {
    items: ({ query }: { query: string }) => {
      setSearchTerm(query)
      return searchResults.filter(item => 
        item.title.toLowerCase().includes(query.toLowerCase()) ||
        item.slug.toLowerCase().includes(query.toLowerCase())
      )
    },
    render: () => {
      let component: any
      let popup: any

      return {
        onStart: (props: any) => {
          component = new ObjectSuggestionComponent({
            items: props.items,
            command: props.command,
          })

          if (!props.clientRect) {
            return
          }

          popup = document.createElement('div')
          popup.className = 'tiptap-suggestion-popup'
          document.body.appendChild(popup)
          
          // Render the component
          const root = document.createElement('div')
          popup.appendChild(root)
          
          // Simple rendering - in a real app you'd use ReactDOM.render
          root.innerHTML = `
            <div class="bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto min-w-64">
              ${props.items.map((item: ObjectSuggestion, index: number) => `
                <button class="w-full text-left px-3 py-2 hover:bg-gray-100 flex items-center gap-2" data-index="${index}">
                  <div class="flex-1">
                    <div class="font-medium">${item.title}</div>
                    <div class="text-sm text-gray-500">${item.type} • ${item.slug}</div>
                  </div>
                </button>
              `).join('')}
            </div>
          `
          
          // Add click handlers
          root.addEventListener('click', (e) => {
            const button = e.target.closest('button[data-index]')
            if (button) {
              const index = parseInt(button.dataset.index)
              props.command(props.items[index])
            }
          })
        },
        onUpdate: (props: any) => {
          if (!component || !popup) return
          
          const popupContent = popup.querySelector('div')
          if (popupContent) {
            popupContent.innerHTML = `
              <div class="bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto min-w-64">
                ${props.items.map((item: ObjectSuggestion, index: number) => `
                  <button class="w-full text-left px-3 py-2 hover:bg-gray-100 flex items-center gap-2" data-index="${index}">
                    <div class="flex-1">
                      <div class="font-medium">${item.title}</div>
                      <div class="text-sm text-gray-500">${item.type} • ${item.slug}</div>
                    </div>
                  </button>
                `).join('')}
              </div>
            `
          }
        },
        onKeyDown: (props: any) => {
          if (props.event.key === 'Escape') {
            return true
          }
          return false
        },
        onExit: () => {
          if (popup) {
            popup.remove()
          }
        },
      }
    },
  }

  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'text-blue-600 underline cursor-pointer',
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
      Mention.configure({
        HTMLAttributes: {
          class: 'mention',
        },
        suggestion: {
          ...suggestion,
          char: '[[',
          startOfLine: false,
        },
      }),
    ],
    content,
    editable,
    onUpdate: ({ editor }) => {
      onChange?.(editor.getHTML())
    },
  })

  return (
    <div className={cn("tiptap-editor", className)}>
      <EditorContent 
        editor={editor} 
        className="prose prose-sm max-w-none focus:outline-none"
      />
      <style jsx global>{`
        .tiptap-editor .ProseMirror {
          outline: none;
          min-height: 100px;
          padding: 12px;
          border: 1px solid hsl(var(--border));
          border-radius: 6px;
        }
        
        .tiptap-editor .ProseMirror:focus {
          border-color: hsl(var(--ring));
          box-shadow: 0 0 0 2px hsl(var(--ring) / 0.2);
        }
        
        .tiptap-editor .ProseMirror p.is-editor-empty:first-child::before {
          color: hsl(var(--muted-foreground));
          content: attr(data-placeholder);
          float: left;
          height: 0;
          pointer-events: none;
        }
        
        .tiptap-editor .mention {
          background-color: hsl(var(--accent));
          color: hsl(var(--accent-foreground));
          padding: 2px 4px;
          border-radius: 4px;
          font-weight: 500;
        }
        
        .tiptap-suggestion-popup {
          position: absolute;
          z-index: 1000;
        }
      `}</style>
    </div>
  )
}
