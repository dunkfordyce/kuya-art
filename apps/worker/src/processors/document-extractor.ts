import axios from 'axios'

export interface DocumentExtractionResult {
  text: string
  language?: string
  method: 'tika'
  metadata?: any
}

export async function processDocumentExtraction(
  fileBuffer: Buffer,
  contentType: string
): Promise<DocumentExtractionResult> {
  try {
    const tikaUrl = process.env.TIKA_URL || 'http://tika:9998'
    
    // Extract text using Apache Tika
    const textResponse = await axios.post(
      `${tikaUrl}/tika`,
      fileBuffer,
      {
        headers: {
          'Content-Type': contentType,
          'Accept': 'text/plain',
        },
        timeout: 60000, // 60 second timeout for document processing
      }
    )

    // Extract metadata using Apache Tika
    const metadataResponse = await axios.post(
      `${tikaUrl}/meta`,
      fileBuffer,
      {
        headers: {
          'Content-Type': contentType,
          'Accept': 'application/json',
        },
        timeout: 30000,
      }
    )

    const extractedText = textResponse.data || ''
    const metadata = metadataResponse.data || {}

    // Detect language if not provided in metadata
    let language = metadata['language'] || metadata['dc:language']
    if (!language && extractedText.length > 100) {
      // Simple language detection based on common words
      language = detectLanguage(extractedText)
    }

    return {
      text: extractedText,
      language,
      method: 'tika',
      metadata: {
        ...metadata,
        contentType,
        extractedAt: new Date().toISOString(),
      },
    }
  } catch (error) {
    console.error('Document extraction failed:', error)
    throw error
  }
}

function detectLanguage(text: string): string {
  // Simple language detection based on common words
  const textLower = text.toLowerCase()
  
  // English common words
  const englishWords = ['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by']
  const englishCount = englishWords.reduce((count, word) => {
    return count + (textLower.split(word).length - 1)
  }, 0)

  // Spanish common words
  const spanishWords = ['el', 'la', 'de', 'que', 'y', 'a', 'en', 'un', 'es', 'se', 'no', 'te', 'lo', 'le']
  const spanishCount = spanishWords.reduce((count, word) => {
    return count + (textLower.split(word).length - 1)
  }, 0)

  // French common words
  const frenchWords = ['le', 'de', 'et', 'à', 'un', 'il', 'être', 'et', 'en', 'avoir', 'que', 'pour', 'dans', 'ce']
  const frenchCount = frenchWords.reduce((count, word) => {
    return count + (textLower.split(word).length - 1)
  }, 0)

  if (spanishCount > englishCount && spanishCount > frenchCount) {
    return 'spa'
  } else if (frenchCount > englishCount && frenchCount > spanishCount) {
    return 'fra'
  } else {
    return 'eng' // Default to English
  }
}
