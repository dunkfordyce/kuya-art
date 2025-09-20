import axios from 'axios'
import { spawn } from 'child_process'
import { promises as fs } from 'fs'
import path from 'path'
import os from 'os'

export interface TranscriptionResult {
  text: string
  language: string
  method: 'whisper' | 'whisper-api'
  confidence?: number
  duration?: number
}

export async function processTranscription(
  fileBuffer: Buffer,
  contentType: string
): Promise<TranscriptionResult> {
  try {
    // Check if Whisper API is available
    if (process.env.WHISPER_API_URL) {
      return await processWithWhisperAPI(fileBuffer, contentType)
    } else {
      return await processWithWhisperCLI(fileBuffer, contentType)
    }
  } catch (error) {
    console.error('Transcription processing failed:', error)
    throw error
  }
}

async function processWithWhisperAPI(
  fileBuffer: Buffer,
  contentType: string
): Promise<TranscriptionResult> {
  try {
    const response = await axios.post(
      `${process.env.WHISPER_API_URL}/transcribe`,
      fileBuffer,
      {
        headers: {
          'Content-Type': contentType,
        },
        timeout: 300000, // 5 minute timeout for transcription
      }
    )

    const { text, language, confidence, duration } = response.data

    return {
      text: text || '',
      language: language || 'en',
      method: 'whisper-api',
      confidence,
      duration,
    }
  } catch (error) {
    console.warn('Whisper API failed, falling back to CLI:', error)
    return await processWithWhisperCLI(fileBuffer, contentType)
  }
}

async function processWithWhisperCLI(
  fileBuffer: Buffer,
  contentType: string
): Promise<TranscriptionResult> {
  const tempDir = os.tmpdir()
  const inputFile = path.join(tempDir, `input-${Date.now()}.${getFileExtension(contentType)}`)
  const outputFile = path.join(tempDir, `output-${Date.now()}.json`)

  try {
    // Write buffer to temporary file
    await fs.writeFile(inputFile, fileBuffer)

    // Run Whisper.cpp via CLI
    const whisperProcess = spawn('whisper', [
      inputFile,
      '--output_format', 'json',
      '--output_dir', tempDir,
      '--model', 'base', // Use base model for faster processing
      '--language', 'en', // Default to English, could be made configurable
    ])

    return new Promise((resolve, reject) => {
      let stdout = ''
      let stderr = ''

      whisperProcess.stdout.on('data', (data) => {
        stdout += data.toString()
      })

      whisperProcess.stderr.on('data', (data) => {
        stderr += data.toString()
      })

      whisperProcess.on('close', async (code) => {
        try {
          if (code !== 0) {
            throw new Error(`Whisper process exited with code ${code}: ${stderr}`)
          }

          // Read the output JSON file
          const outputData = await fs.readFile(outputFile, 'utf-8')
          const result = JSON.parse(outputData)

          resolve({
            text: result.text || '',
            language: result.language || 'en',
            method: 'whisper',
            confidence: result.segments?.[0]?.avg_logprob ? Math.exp(result.segments[0].avg_logprob) : undefined,
            duration: result.duration,
          })
        } catch (error) {
          reject(error)
        } finally {
          // Clean up temporary files
          try {
            await fs.unlink(inputFile)
            await fs.unlink(outputFile)
          } catch (cleanupError) {
            console.warn('Could not clean up temporary files:', cleanupError)
          }
        }
      })

      whisperProcess.on('error', (error) => {
        reject(new Error(`Failed to start Whisper process: ${error.message}`))
      })
    })
  } catch (error) {
    // Clean up temporary files on error
    try {
      await fs.unlink(inputFile)
      await fs.unlink(outputFile)
    } catch (cleanupError) {
      console.warn('Could not clean up temporary files:', cleanupError)
    }
    throw error
  }
}

function getFileExtension(contentType: string): string {
  const extensions: { [key: string]: string } = {
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'video/mp4': 'mp4',
    'video/avi': 'avi',
    'video/mov': 'mov',
    'video/quicktime': 'mov',
  }

  return extensions[contentType] || 'wav'
}
