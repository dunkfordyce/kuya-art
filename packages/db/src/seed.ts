import { PrismaClient } from '@prisma/client'
import { seedRoles, seedAdminUser } from './seed-roles'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database with sample data...')

  // Seed roles and admin user
  await seedRoles()
  await seedAdminUser()

  // Create sample users
  const users = await createSampleUsers()
  
  // Create sample tags
  const tags = await createSampleTags()
  
  // Create sample objects (artworks, collections, projects)
  const objects = await createSampleObjects(users)
  
  // Create sample relations between objects
  await createSampleRelations(objects)
  
  // Create sample media assets
  await createSampleMediaAssets(objects)
  
  // Create sample comments
  await createSampleComments(objects, users)
  
  // Create sample suggestions
  await createSampleSuggestions(objects, users)
  
  // Create object-tag relationships
  await createObjectTagRelationships(objects, tags)

  console.log('✅ Database seeding completed successfully!')
}

async function createSampleUsers() {
  console.log('👥 Creating sample users...')
  
  const users = []
  
  // Test user with commenter role
  const testUser = await prisma.user.upsert({
    where: { email: 'test@example.com' },
    update: {},
    create: {
      email: 'test@example.com',
      name: 'Test User',
    },
  })
  users.push(testUser)

  // Artist user
  const artistUser = await prisma.user.upsert({
    where: { email: 'artist@example.com' },
    update: {},
    create: {
      email: 'artist@example.com',
      name: 'Jane Artist',
    },
  })
  users.push(artistUser)

  // Curator user
  const curatorUser = await prisma.user.upsert({
    where: { email: 'curator@example.com' },
    update: {},
    create: {
      email: 'curator@example.com',
      name: 'Bob Curator',
    },
  })
  users.push(curatorUser)

  // Assign roles
  const commenterRole = await prisma.role.findUnique({ where: { name: 'commenter' } })
  const artistRole = await prisma.role.findUnique({ where: { name: 'artist' } })
  const curatorRole = await prisma.role.findUnique({ where: { name: 'curator' } })

  if (commenterRole) {
    await prisma.membership.upsert({
      where: { userId_roleId: { userId: testUser.id, roleId: commenterRole.id } },
      update: {},
      create: { userId: testUser.id, roleId: commenterRole.id }
    })
  }

  if (artistRole) {
    await prisma.membership.upsert({
      where: { userId_roleId: { userId: artistUser.id, roleId: artistRole.id } },
      update: {},
      create: { userId: artistUser.id, roleId: artistRole.id }
    })
  }

  if (curatorRole) {
    await prisma.membership.upsert({
      where: { userId_roleId: { userId: curatorUser.id, roleId: curatorRole.id } },
      update: {},
      create: { userId: curatorUser.id, roleId: curatorRole.id }
    })
  }

  console.log(`Created ${users.length} users`)
  return users
}

async function createSampleTags() {
  console.log('🏷️ Creating sample tags...')
  
  const tagData = [
    { name: 'abstract', description: 'Abstract art', color: '#FF6B6B' },
    { name: 'portrait', description: 'Portrait art', color: '#4ECDC4' },
    { name: 'landscape', description: 'Landscape art', color: '#45B7D1' },
    { name: 'digital', description: 'Digital art', color: '#96CEB4' },
    { name: 'traditional', description: 'Traditional media', color: '#FFEAA7' },
    { name: 'contemporary', description: 'Contemporary art', color: '#DDA0DD' },
    { name: 'sculpture', description: 'Sculptural works', color: '#98D8C8' },
    { name: 'photography', description: 'Photographic works', color: '#F7DC6F' }
  ]

  const tags = []
  for (const tag of tagData) {
    const createdTag = await prisma.tag.upsert({
      where: { name: tag.name },
      update: {},
      create: tag
    })
    tags.push(createdTag)
  }

  console.log(`Created ${tags.length} tags`)
  return tags
}

async function createSampleObjects(users: any[]) {
  console.log('🎨 Creating sample objects...')
  
  const objects = []
  
  // Artworks
  const artworks = [
    {
      slug: 'sunset-over-mountains',
      title: 'Sunset Over Mountains',
      summary: 'A breathtaking landscape painting capturing the golden hour',
      type: 'artwork',
      visibility: 'PUBLIC' as const,
      ownerId: users[1].id, // artist
      customFields: {
        medium: 'Oil on canvas',
        dimensions: '24x36 inches',
        year: 2023,
        location: 'Rocky Mountains, Colorado'
      },
      year: 2023,
      location: 'Rocky Mountains, Colorado',
      medium: 'Oil on canvas',
      style: 'Realism'
    },
    {
      slug: 'abstract-composition-1',
      title: 'Abstract Composition #1',
      summary: 'An exploration of color and form in abstract expressionism',
      type: 'artwork',
      visibility: 'PUBLIC' as const,
      ownerId: users[1].id, // artist
      customFields: {
        medium: 'Acrylic on canvas',
        dimensions: '30x40 inches',
        year: 2023,
        technique: 'Mixed media with collage elements'
      },
      year: 2023,
      medium: 'Acrylic on canvas',
      style: 'Abstract Expressionism'
    },
    {
      slug: 'digital-portrait-series',
      title: 'Digital Portrait Series',
      summary: 'A collection of digital portraits exploring identity',
      type: 'artwork',
      visibility: 'UNLISTED' as const,
      ownerId: users[1].id, // artist
      customFields: {
        medium: 'Digital art',
        software: 'Photoshop, Procreate',
        year: 2023,
        series: 'Identity Exploration'
      },
      year: 2023,
      medium: 'Digital art',
      style: 'Contemporary'
    }
  ]

  // Collections
  const collections = [
    {
      slug: 'mountain-landscapes',
      title: 'Mountain Landscapes Collection',
      summary: 'A curated collection of mountain landscape artworks',
      type: 'collection',
      visibility: 'PUBLIC' as const,
      ownerId: users[2].id, // curator
      customFields: {
        theme: 'Mountain landscapes',
        curator: 'Bob Curator',
        year: 2023
      },
      year: 2023
    },
    {
      slug: 'contemporary-digital-art',
      title: 'Contemporary Digital Art',
      summary: 'Showcasing innovative digital art techniques',
      type: 'collection',
      visibility: 'PUBLIC' as const,
      ownerId: users[2].id, // curator
      customFields: {
        theme: 'Digital innovation',
        curator: 'Bob Curator',
        year: 2023
      },
      year: 2023
    }
  ]

  // Projects
  const projects = [
    {
      slug: 'identity-exploration-project',
      title: 'Identity Exploration Project',
      summary: 'An ongoing project exploring themes of identity and self',
      type: 'project',
      visibility: 'PRIVATE' as const,
      ownerId: users[1].id, // artist
      customFields: {
        status: 'In progress',
        startDate: '2023-01-01',
        expectedCompletion: '2024-06-01'
      }
    }
  ]

  // Create all objects
  for (const obj of [...artworks, ...collections, ...projects]) {
    const createdObject = await prisma.object.upsert({
      where: { slug: obj.slug },
      update: {},
      create: {
        ...obj,
        allowedUserIds: [],
        allowedGroupIds: []
      }
    })
    objects.push(createdObject)
  }

  console.log(`Created ${objects.length} objects`)
  return objects
}

async function createSampleRelations(objects: any[]) {
  console.log('🔗 Creating sample relations...')
  
  const relations = [
    {
      fromSlug: 'sunset-over-mountains',
      toSlug: 'mountain-landscapes',
      type: 'part_of',
      properties: { role: 'featured_artwork' }
    },
    {
      fromSlug: 'digital-portrait-series',
      toSlug: 'contemporary-digital-art',
      type: 'part_of',
      properties: { role: 'showcase_piece' }
    },
    {
      fromSlug: 'digital-portrait-series',
      toSlug: 'identity-exploration-project',
      type: 'part_of',
      properties: { role: 'project_artwork' }
    },
    {
      fromSlug: 'abstract-composition-1',
      toSlug: 'sunset-over-mountains',
      type: 'inspired_by',
      properties: { influence: 'color_palette' }
    }
  ]

  for (const rel of relations) {
    const fromObject = objects.find(o => o.slug === rel.fromSlug)
    const toObject = objects.find(o => o.slug === rel.toSlug)
    
    if (fromObject && toObject) {
      await prisma.relation.upsert({
        where: {
          fromId_toId_type: {
            fromId: fromObject.id,
            toId: toObject.id,
            type: rel.type
          }
        },
        update: {},
        create: {
          fromId: fromObject.id,
          toId: toObject.id,
          type: rel.type,
          properties: rel.properties
        }
      })
    }
  }

  console.log(`Created ${relations.length} relations`)
}

async function createSampleMediaAssets(objects: any[]) {
  console.log('📸 Creating sample media assets...')
  
  const mediaAssets = [
    {
      objectSlug: 'sunset-over-mountains',
      kind: 'IMAGE' as const,
      storageKey: 'artworks/sunset-mountains/main.jpg',
      metadata: {
        filename: 'sunset-mountains.jpg',
        size: 2048576,
        mimeType: 'image/jpeg',
        width: 1920,
        height: 1080
      },
      thumbUrls: {
        small: '/thumbs/sunset-mountains-small.jpg',
        medium: '/thumbs/sunset-mountains-medium.jpg',
        large: '/thumbs/sunset-mountains-large.jpg'
      }
    },
    {
      objectSlug: 'abstract-composition-1',
      kind: 'IMAGE' as const,
      storageKey: 'artworks/abstract-comp-1/main.jpg',
      metadata: {
        filename: 'abstract-composition-1.jpg',
        size: 1536000,
        mimeType: 'image/jpeg',
        width: 1600,
        height: 1200
      },
      thumbUrls: {
        small: '/thumbs/abstract-comp-1-small.jpg',
        medium: '/thumbs/abstract-comp-1-medium.jpg',
        large: '/thumbs/abstract-comp-1-large.jpg'
      }
    },
    {
      objectSlug: 'digital-portrait-series',
      kind: 'IMAGE' as const,
      storageKey: 'artworks/digital-portraits/portrait-1.jpg',
      metadata: {
        filename: 'digital-portrait-1.jpg',
        size: 1024000,
        mimeType: 'image/jpeg',
        width: 1200,
        height: 1200
      },
      thumbUrls: {
        small: '/thumbs/digital-portrait-1-small.jpg',
        medium: '/thumbs/digital-portrait-1-medium.jpg',
        large: '/thumbs/digital-portrait-1-large.jpg'
      }
    }
  ]

  for (const asset of mediaAssets) {
    const object = objects.find(o => o.slug === asset.objectSlug)
    if (object) {
      await prisma.mediaAsset.upsert({
        where: {
          objectId_kind_storageKey: {
            objectId: object.id,
            kind: asset.kind,
            storageKey: asset.storageKey
          }
        },
        update: {},
        create: {
          objectId: object.id,
          kind: asset.kind,
          storageKey: asset.storageKey,
          metadata: asset.metadata,
          thumbUrls: asset.thumbUrls
        }
      })
    }
  }

  console.log(`Created ${mediaAssets.length} media assets`)
}

async function createSampleComments(objects: any[], users: any[]) {
  console.log('💬 Creating sample comments...')
  
  const comments = [
    {
      objectSlug: 'sunset-over-mountains',
      authorEmail: 'test@example.com',
      body: 'This is absolutely stunning! The way you captured the light is incredible.',
      anchor: null
    },
    {
      objectSlug: 'sunset-over-mountains',
      authorEmail: 'curator@example.com',
      body: 'Excellent use of color temperature to convey the time of day.',
      anchor: null
    },
    {
      objectSlug: 'abstract-composition-1',
      authorEmail: 'test@example.com',
      body: 'I love the energy in this piece. The composition really draws you in.',
      anchor: null
    },
    {
      objectSlug: 'digital-portrait-series',
      authorEmail: 'curator@example.com',
      body: 'This series shows great technical skill and conceptual depth.',
      anchor: null
    }
  ]

  for (const comment of comments) {
    const object = objects.find(o => o.slug === comment.objectSlug)
    const author = users.find(u => u.email === comment.authorEmail)
    
    if (object && author) {
      await prisma.comment.create({
        data: {
          objectId: object.id,
          authorId: author.id,
          body: comment.body,
          anchor: comment.anchor
        }
      })
    }
  }

  console.log(`Created ${comments.length} comments`)
}

async function createSampleSuggestions(objects: any[], users: any[]) {
  console.log('💡 Creating sample suggestions...')
  
  const suggestions = [
    {
      objectSlug: 'sunset-over-mountains',
      authorEmail: 'curator@example.com',
      patch: [
        { op: 'replace', path: '/title', value: 'Sunset Over Rocky Mountains' }
      ],
      status: 'PENDING' as const
    },
    {
      objectSlug: 'abstract-composition-1',
      authorEmail: 'test@example.com',
      patch: [
        { op: 'add', path: '/customFields/technique', value: 'Impasto technique with palette knife' }
      ],
      status: 'APPROVED' as const,
      reviewerEmail: 'artist@example.com'
    }
  ]

  for (const suggestion of suggestions) {
    const object = objects.find(o => o.slug === suggestion.objectSlug)
    const author = users.find(u => u.email === suggestion.authorEmail)
    const reviewer = suggestion.reviewerEmail ? 
      users.find(u => u.email === suggestion.reviewerEmail) : null
    
    if (object && author) {
      await prisma.suggestion.create({
        data: {
          objectId: object.id,
          authorId: author.id,
          patch: suggestion.patch,
          status: suggestion.status,
          reviewerId: reviewer?.id
        }
      })
    }
  }

  console.log(`Created ${suggestions.length} suggestions`)
}

async function createObjectTagRelationships(objects: any[], tags: any[]) {
  console.log('🏷️ Creating object-tag relationships...')
  
  const relationships = [
    { objectSlug: 'sunset-over-mountains', tagNames: ['landscape', 'traditional', 'contemporary'] },
    { objectSlug: 'abstract-composition-1', tagNames: ['abstract', 'traditional', 'contemporary'] },
    { objectSlug: 'digital-portrait-series', tagNames: ['portrait', 'digital', 'contemporary'] },
    { objectSlug: 'mountain-landscapes', tagNames: ['landscape', 'traditional'] },
    { objectSlug: 'contemporary-digital-art', tagNames: ['digital', 'contemporary'] },
    { objectSlug: 'identity-exploration-project', tagNames: ['portrait', 'digital', 'contemporary'] }
  ]

  for (const rel of relationships) {
    const object = objects.find(o => o.slug === rel.objectSlug)
    if (object) {
      for (const tagName of rel.tagNames) {
        const tag = tags.find(t => t.name === tagName)
        if (tag) {
          await prisma.objectTag.upsert({
            where: {
              objectId_tagId: {
                objectId: object.id,
                tagId: tag.id
              }
            },
            update: {},
            create: {
              objectId: object.id,
              tagId: tag.id
            }
          })
        }
      }
    }
  }

  console.log(`Created object-tag relationships`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
