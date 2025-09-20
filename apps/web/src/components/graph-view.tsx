'use client'

import { useEffect, useRef, useState } from 'react'
import cytoscape from 'cytoscape'
import { api } from '@/lib/trpc'
import { cn } from '@/lib/utils'

interface GraphViewProps {
  objectId?: string
  className?: string
  height?: number
  onNodeClick?: (nodeId: string) => void
  onNodeDoubleClick?: (nodeId: string) => void
}

interface GraphNode {
  data: {
    id: string
    label: string
    type: string
    title: string
    slug: string
  }
  classes?: string
}

interface GraphEdge {
  data: {
    id: string
    source: string
    target: string
    label: string
    type: string
  }
  classes?: string
}

export function GraphView({ 
  objectId, 
  className, 
  height = 400,
  onNodeClick,
  onNodeDoubleClick 
}: GraphViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const cyRef = useRef<cytoscape.Core | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Fetch object details if objectId is provided
  const { data: object } = api.objects.getById.useQuery(
    { id: objectId! },
    { enabled: !!objectId }
  )

  // Fetch relations for the object
  const { data: relationsData } = api.relations.getByObject.useQuery(
    { 
      objectId: objectId!, 
      direction: 'both',
      page: 1,
      limit: 100
    },
    { enabled: !!objectId }
  )

  useEffect(() => {
    if (!containerRef.current || !object || !relationsData) return

    setIsLoading(true)
    setError(null)

    try {
      // Destroy existing instance
      if (cyRef.current) {
        cyRef.current.destroy()
      }

      // Prepare nodes and edges
      const nodes: GraphNode[] = []
      const edges: GraphEdge[] = []

      // Add the main object as a node
      nodes.push({
        data: {
          id: object.id,
          label: object.title,
          type: object.type,
          title: object.title,
          slug: object.slug,
        },
        classes: 'main-object'
      })

      // Add related objects as nodes
      const relatedObjects = new Set<string>()
      
      relationsData.relations.forEach(relation => {
        // Add source object if not already added
        if (relation.fromObject && !relatedObjects.has(relation.fromObject.id)) {
          nodes.push({
            data: {
              id: relation.fromObject.id,
              label: relation.fromObject.title,
              type: relation.fromObject.type,
              title: relation.fromObject.title,
              slug: relation.fromObject.slug,
            },
            classes: 'related-object'
          })
          relatedObjects.add(relation.fromObject.id)
        }

        // Add target object if not already added
        if (relation.toObject && !relatedObjects.has(relation.toObject.id)) {
          nodes.push({
            data: {
              id: relation.toObject.id,
              label: relation.toObject.title,
              type: relation.toObject.type,
              title: relation.toObject.title,
              slug: relation.toObject.slug,
            },
            classes: 'related-object'
          })
          relatedObjects.add(relation.toObject.id)
        }

        // Add edge
        edges.push({
          data: {
            id: relation.id,
            source: relation.fromId,
            target: relation.toId,
            label: relation.type,
            type: relation.type,
          },
          classes: `relation-${relation.type.replace(/_/g, '-')}`
        })
      })

      // Initialize Cytoscape
      cyRef.current = cytoscape({
        container: containerRef.current,
        elements: [...nodes, ...edges],
        style: [
          {
            selector: 'node',
            style: {
              'background-color': '#3b82f6',
              'label': 'data(label)',
              'text-valign': 'center',
              'text-halign': 'center',
              'color': 'white',
              'font-size': '12px',
              'font-weight': 'bold',
              'text-outline-width': 2,
              'text-outline-color': '#1e40af',
              'width': '60px',
              'height': '60px',
              'border-width': 2,
              'border-color': '#1e40af',
            }
          },
          {
            selector: 'node.main-object',
            style: {
              'background-color': '#ef4444',
              'border-color': '#dc2626',
              'text-outline-color': '#dc2626',
              'width': '80px',
              'height': '80px',
              'font-size': '14px',
            }
          },
          {
            selector: 'node.related-object',
            style: {
              'background-color': '#10b981',
              'border-color': '#059669',
              'text-outline-color': '#059669',
            }
          },
          {
            selector: 'edge',
            style: {
              'width': 2,
              'line-color': '#6b7280',
              'target-arrow-color': '#6b7280',
              'target-arrow-shape': 'triangle',
              'curve-style': 'bezier',
              'label': 'data(label)',
              'font-size': '10px',
              'text-rotation': 'autorotate',
              'text-margin-y': -10,
            }
          },
          {
            selector: 'edge.relation-part-of',
            style: {
              'line-color': '#8b5cf6',
              'target-arrow-color': '#8b5cf6',
            }
          },
          {
            selector: 'edge.relation-inspired-by',
            style: {
              'line-color': '#f59e0b',
              'target-arrow-color': '#f59e0b',
            }
          },
          {
            selector: 'edge.relation-related-to',
            style: {
              'line-color': '#06b6d4',
              'target-arrow-color': '#06b6d4',
            }
          },
        ],
        layout: {
          name: 'cose',
          idealEdgeLength: 100,
          nodeOverlap: 20,
          refresh: 20,
          fit: true,
          padding: 30,
          randomize: false,
          componentSpacing: 100,
          nodeRepulsion: 400000,
          edgeElasticity: 100,
          nestingFactor: 5,
          gravity: 80,
          numIter: 1000,
          initialTemp: 200,
          coolingFactor: 0.95,
          minTemp: 1.0,
        },
        minZoom: 0.1,
        maxZoom: 3,
      })

      // Add event listeners
      cyRef.current.on('tap', 'node', (event) => {
        const node = event.target
        onNodeClick?.(node.id())
      })

      cyRef.current.on('dbltap', 'node', (event) => {
        const node = event.target
        onNodeDoubleClick?.(node.id())
      })

      // Add hover effects
      cyRef.current.on('mouseover', 'node', (event) => {
        const node = event.target
        node.style('background-color', '#fbbf24')
        node.style('border-color', '#f59e0b')
      })

      cyRef.current.on('mouseout', 'node', (event) => {
        const node = event.target
        if (node.hasClass('main-object')) {
          node.style('background-color', '#ef4444')
          node.style('border-color', '#dc2626')
        } else {
          node.style('background-color', '#10b981')
          node.style('border-color', '#059669')
        }
      })

      setIsLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load graph')
      setIsLoading(false)
    }

    return () => {
      if (cyRef.current) {
        cyRef.current.destroy()
        cyRef.current = null
      }
    }
  }, [object, relationsData, onNodeClick, onNodeDoubleClick])

  if (isLoading) {
    return (
      <div className={cn("flex items-center justify-center", className)} style={{ height }}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
          <p className="text-sm text-gray-600">Loading graph...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn("flex items-center justify-center", className)} style={{ height }}>
        <div className="text-center text-red-600">
          <p className="text-sm">Error loading graph: {error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("graph-view", className)}>
      <div 
        ref={containerRef} 
        className="w-full border border-gray-200 rounded-lg"
        style={{ height }}
      />
      <style jsx global>{`
        .graph-view .cytoscape-container {
          width: 100%;
          height: 100%;
        }
      `}</style>
    </div>
  )
}
