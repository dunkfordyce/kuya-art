import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function seedRoles() {
  console.log('Seeding roles...')

  // Create default roles
  const roles = [
    {
      name: 'viewer',
      description: 'Can view public and accessible content',
      permissions: {
        view: ['public', 'unlisted', 'private'],
        comment: false,
        edit: false,
        delete: false
      }
    },
    {
      name: 'commenter',
      description: 'Can view and comment on accessible content',
      permissions: {
        view: ['public', 'unlisted', 'private'],
        comment: true,
        edit: false,
        delete: false
      }
    },
    {
      name: 'editor',
      description: 'Can view, comment, and edit accessible content',
      permissions: {
        view: ['public', 'unlisted', 'private'],
        comment: true,
        edit: true,
        delete: false
      }
    },
    {
      name: 'admin',
      description: 'Full system access',
      permissions: {
        view: ['public', 'unlisted', 'private'],
        comment: true,
        edit: true,
        delete: true,
        manageUsers: true,
        manageRoles: true,
        systemAdmin: true
      }
    }
  ]

  for (const roleData of roles) {
    await prisma.role.upsert({
      where: { name: roleData.name },
      update: roleData,
      create: roleData
    })
    console.log(`✓ Created/updated role: ${roleData.name}`)
  }
}

async function seedAdminUser() {
  console.log('Seeding admin user...')

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@kuya-art.com'
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123'
  const hashedPassword = await bcrypt.hash(adminPassword, 12)

  // Create admin user
  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'System Administrator',
      password: hashedPassword
    },
    create: {
      email: adminEmail,
      name: 'System Administrator',
      password: hashedPassword,
      emailVerified: new Date()
    }
  })

  // Get admin role
  const adminRole = await prisma.role.findUnique({
    where: { name: 'admin' }
  })

  if (adminRole) {
    // Assign admin role to user
    await prisma.membership.upsert({
      where: {
        userId_roleId: {
          userId: adminUser.id,
          roleId: adminRole.id
        }
      },
      update: {},
      create: {
        userId: adminUser.id,
        roleId: adminRole.id
      }
    })
    console.log(`✓ Created/updated admin user: ${adminEmail}`)
  }
}

async function main() {
  try {
    await seedRoles()
    await seedAdminUser()
    console.log('✓ Database seeded successfully!')
  } catch (error) {
    console.error('Error seeding database:', error)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main()
}

export { seedRoles, seedAdminUser }
