import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { ArtworkGrid } from '@/components/artwork-grid'
import { UploadButton } from '@/components/upload-button'

export default async function HomePage() {
  const session = await getServerSession(authOptions)

  if (!session) {
    redirect('/auth/signin')
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">My Art Collection</h1>
        <UploadButton />
      </div>
      <ArtworkGrid />
    </div>
  )
}
