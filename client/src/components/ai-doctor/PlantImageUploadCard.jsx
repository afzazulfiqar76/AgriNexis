import { useEffect, useRef, useState } from 'react'
import { Camera, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { CARD_HOVER_ACTION, TRANSITION_UI } from '@/constants/uiClasses'
import { predictPlantDisease } from '@/services/aiDoctorApi'
import { cn } from '@/utils/cn'

const PLANT_OPTIONS = ['Coriander', 'Tomato', 'Green Chillies', 'Roses', 'Marigold']
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png']
const ACCEPTED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png']

function getErrorMessage(error) {
  if (error.errorCode === 'MODEL_NOT_CONFIGURED' || error.status === 503) {
    return 'The plant diagnosis model is not available yet. Please try again later.'
  }
  if (error.status === 401) {
    return 'Your session has expired. Please sign in again to continue.'
  }
  return error.message || 'Unable to analyze this image. Please try again.'
}

function formatConfidence(value) {
  const confidence = Number(value)
  return Number.isFinite(confidence) ? `${confidence.toFixed(2)}%` : 'Unavailable'
}

export function PlantImageUploadCard({ onPrediction }) {
  const fileInputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)
  const [selectedPlant, setSelectedPlant] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [prediction, setPrediction] = useState(null)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function selectImage(file) {
    setErrorMessage('')
    setPrediction(null)
    if (!file) return

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (
      !ACCEPTED_IMAGE_EXTENSIONS.includes(extension) ||
      (file.type && !ACCEPTED_IMAGE_TYPES.includes(file.type))
    ) {
      setImageFile(null)
      setPreviewUrl('')
      setErrorMessage('Choose a JPG or PNG image.')
      return
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setImageFile(null)
      setPreviewUrl('')
      setErrorMessage('The image must be 10 MB or smaller.')
      return
    }

    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  function handleDragOver(event) {
    event.preventDefault()
    setIsDragging(true)
  }

  function handleDragLeave() {
    setIsDragging(false)
  }

  function handleDrop(event) {
    event.preventDefault()
    setIsDragging(false)
    selectImage(event.dataTransfer.files?.[0])
  }

  function openFilePicker() {
    fileInputRef.current?.click()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage('')
    setPrediction(null)

    if (!selectedPlant) {
      setErrorMessage('Select a plant before requesting a diagnosis.')
      return
    }
    if (!imageFile) {
      setErrorMessage('Choose a JPG or PNG plant image first.')
      return
    }

    setIsLoading(true)
    try {
      const result = await predictPlantDisease(imageFile, selectedPlant)
      setPrediction(result)
      onPrediction?.(result)
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <article>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label htmlFor="plant-name" className="block text-sm font-semibold text-gray-700">
          Select Plant
        </label>
        <select
          id="plant-name"
          value={selectedPlant}
          onChange={(event) => setSelectedPlant(event.target.value)}
          className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
        >
          <option value="">Choose a plant</option>
          {PLANT_OPTIONS.map((plant) => (
            <option key={plant} value={plant}>
              {plant}
            </option>
          ))}
        </select>

        <label
          htmlFor="plant-image-upload"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-6 py-12',
            TRANSITION_UI,
            isDragging
              ? 'border-purple-300 bg-violet-50/60 shadow-lg shadow-purple-200/30'
              : cn(
                  'border-violet-200 bg-white hover:border-purple-300/80 hover:bg-violet-50/40',
                  CARD_HOVER_ACTION,
                ),
          )}
        >
          <input
            ref={fileInputRef}
            id="plant-image-upload"
            type="file"
            accept="image/png,image/jpeg"
            className="sr-only"
            onChange={(event) => selectImage(event.target.files?.[0])}
          />

          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected plant"
              className="mb-4 max-h-56 rounded-xl object-contain"
            />
          ) : (
            <span className="flex size-[4.5rem] items-center justify-center rounded-full bg-purple-600 text-white shadow-md shadow-purple-200/50">
              <Camera className="size-8" strokeWidth={2} aria-hidden="true" />
            </span>
          )}

          <h2 className="mt-2 text-lg font-bold text-gray-900">Upload Plant Image</h2>
          <p className="mt-1.5 text-center text-sm text-gray-500">
            Click to upload or drag and drop
          </p>
          <p className="mt-0.5 text-xs text-gray-400">PNG, JPG up to 10MB</p>
          {imageFile ? (
            <p className="mt-2 max-w-full truncate text-xs text-gray-500">{imageFile.name}</p>
          ) : null}
        </label>

        <Button
          type="button"
          variant="gradient"
          onClick={openFilePicker}
          className="h-11 w-full"
          disabled={isLoading}
        >
          <Camera className="size-4" strokeWidth={2} aria-hidden="true" />
          Choose Plant Photo
        </Button>

        <Button
          type="submit"
          variant="primary"
          className="h-11 w-full"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Analyzing image...
            </>
          ) : (
            'Diagnose Plant'
          )}
        </Button>
      </form>

      {errorMessage ? (
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {errorMessage}
        </p>
      ) : null}

      {prediction ? (
        <section
          aria-live="polite"
          className="mt-4 rounded-xl border border-purple-100 bg-violet-50/60 p-4"
        >
          <h3 className="font-bold text-gray-900">Diagnosis Result</h3>
          <p className="mt-1 text-sm text-gray-700">
            {prediction.predicted_disease || 'Prediction result unavailable'}
          </p>
          <p className="mt-1 text-sm text-gray-600">
            Confidence: {formatConfidence(prediction.confidence_score)}
          </p>
          {prediction.disease_information?.treatment ? (
            <p className="mt-3 text-sm text-gray-600">
              <span className="font-semibold">Treatment:</span>{' '}
              {prediction.disease_information.treatment}
            </p>
          ) : null}
        </section>
      ) : null}
    </article>
  )
}
