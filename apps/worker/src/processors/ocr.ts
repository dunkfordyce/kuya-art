import { createWorker } from 'tesseract.js'
import sharp from 'sharp'
import axios from 'axios'

export interface OCRResult {
  text: string
  confidence: number
  language: string
  method: 'tesseract' | 'tesseract-api'
}

export async function processOCR(
  fileBuffer: Buffer,
  contentType: string
): Promise<OCRResult> {
  try {
    // Preprocess image for better OCR results
    const processedBuffer = await preprocessImage(fileBuffer)
    
    // Try Tesseract API first (if available), fallback to local Tesseract
    if (process.env.TESSERACT_API_URL) {
      return await processWithTesseractAPI(processedBuffer)
    } else {
      return await processWithTesseractJS(processedBuffer)
    }
  } catch (error) {
    console.error('OCR processing failed:', error)
    throw error
  }
}

async function preprocessImage(buffer: Buffer): Promise<Buffer> {
  try {
    // Apply image preprocessing to improve OCR accuracy
    return await sharp(buffer)
      .grayscale() // Convert to grayscale
      .normalize() // Normalize contrast
      .sharpen() // Sharpen edges
      .png() // Convert to PNG for better quality
      .toBuffer()
  } catch (error) {
    console.warn('Image preprocessing failed, using original:', error)
    return buffer
  }
}

async function processWithTesseractAPI(buffer: Buffer): Promise<OCRResult> {
  try {
    const response = await axios.post(
      `${process.env.TESSERACT_API_URL}/ocr`,
      buffer,
      {
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        timeout: 30000, // 30 second timeout
      }
    )

    const { text, confidence, language } = response.data

    return {
      text: text || '',
      confidence: confidence || 0,
      language: language || 'eng',
      method: 'tesseract-api',
    }
  } catch (error) {
    console.warn('Tesseract API failed, falling back to local processing:', error)
    return await processWithTesseractJS(buffer)
  }
}

async function processWithTesseractJS(buffer: Buffer): Promise<OCRResult> {
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        console.log(`OCR progress: ${Math.round(m.progress * 100)}%`)
      }
    },
  })

  try {
    const { data } = await worker.recognize(buffer)
    
    return {
      text: data.text || '',
      confidence: data.confidence || 0,
      language: 'eng', // Default to English
      method: 'tesseract',
    }
  } finally {
    await worker.terminate()
  }
}