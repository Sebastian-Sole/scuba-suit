'use client'

import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { MapHelpMenu } from './MapHelpMenu'
import type { MapMouseEvent } from 'maplibre-gl'
import { Map, MapControls, MapMarker, MarkerContent, useMap } from '@/components/ui/map'
import { useMediaQuery } from '@/hooks/useMediaQuery'

export interface SSTMapProps {
  onMapClick?: (lat: number, lon: number) => void
  initialCenter?: [number, number] // [lon, lat]
  initialZoom?: number
  isLoading?: boolean
  selectedLocation?: { lat: number; lon: number } | null
  isSelectionMode?: boolean
  onToggleSelectionMode?: () => void
}

/**
 * Internal child component that uses useMap() to interact with the map instance.
 * Handles click events, panning, cursor management, and keyboard navigation.
 */
function MapInteractionHandler({
  onMapClick,
  isSelectionMode,
  isLoading,
  isMobile,
  selectedLocation,
  onToggleSelectionMode,
  onCoordsChange,
}: {
  onMapClick?: (lat: number, lon: number) => void
  isSelectionMode: boolean
  isLoading: boolean
  isMobile: boolean
  selectedLocation: { lat: number; lon: number } | null
  onToggleSelectionMode?: () => void
  onCoordsChange: (coords: { lat: number; lon: number } | null) => void
}) {
  const { map, isLoaded } = useMap()
  // Track last click coordinates to avoid double-panning when click originated from the map
  const lastClickCoordsRef = useRef<{ lat: number; lon: number } | null>(null)

  // Handle map clicks
  useEffect(() => {
    if (!map || !isLoaded || !onMapClick) return

    const handleClick = (event: MapMouseEvent) => {
      // On mobile: always handle clicks (no selection mode needed)
      // On desktop: only handle clicks when in selection mode
      if (!isMobile && !isSelectionMode) return

      const lat = event.lngLat.lat
      const lon = event.lngLat.lng

      // Track that this location came from a map click
      lastClickCoordsRef.current = { lat, lon }

      // Update coordinates for MapHelpMenu
      onCoordsChange({ lat, lon })

      // Call the parent handler to fetch data
      onMapClick(lat, lon)

      // Exit selection mode after selecting
      if (onToggleSelectionMode) {
        onToggleSelectionMode()
      }
    }

    map.on('click', handleClick)

    return () => {
      map.off('click', handleClick)
    }
  }, [map, isLoaded, onMapClick, isSelectionMode, isMobile, onToggleSelectionMode, onCoordsChange])

  // Pan to selectedLocation when it changes from an external source (e.g., search)
  useEffect(() => {
    if (!map || !isLoaded) return

    if (selectedLocation) {
      // Only pan if the location was NOT set via a map click
      const isFromMapClick =
        lastClickCoordsRef.current !== null &&
        lastClickCoordsRef.current.lat === selectedLocation.lat &&
        lastClickCoordsRef.current.lon === selectedLocation.lon

      if (!isFromMapClick && map.loaded()) {
        map.easeTo({
          center: [selectedLocation.lon, selectedLocation.lat],
          duration: 800,
          essential: true,
        })
      }

      // Update coordinates for MapHelpMenu display
      onCoordsChange({ lat: selectedLocation.lat, lon: selectedLocation.lon })
    } else {
      onCoordsChange(null)
    }

    // Reset last click ref so subsequent external changes pan correctly
    lastClickCoordsRef.current = null
  }, [map, isLoaded, selectedLocation, onCoordsChange])

  // Cursor management
  useEffect(() => {
    if (!map) return

    const canvas = map.getCanvas()
    if (isSelectionMode) {
      canvas.style.cursor = 'crosshair'
    } else if (isLoading) {
      canvas.style.cursor = 'wait'
    } else {
      canvas.style.cursor = ''
    }
  }, [map, isSelectionMode, isLoading])

  // Keyboard navigation: Enter key triggers click at map center
  useEffect(() => {
    if (!map || !onMapClick) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        const center = map.getCenter()
        onMapClick(center.lat, center.lng)
      }
    }

    const container = map.getContainer()
    container.addEventListener('keydown', handleKeyDown)

    return () => {
      container.removeEventListener('keydown', handleKeyDown)
    }
  }, [map, onMapClick])

  return null
}

export const SSTMap = memo(function SSTMap({
  onMapClick,
  initialCenter = [5, 55], // North Sea default
  initialZoom = 4,
  isLoading = false,
  selectedLocation = null,
  isSelectionMode = false,
  onToggleSelectionMode,
}: SSTMapProps) {
  const isMobile = useMediaQuery('(max-width: 639px)')
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lon: number } | null>(null)

  const handleCoordsChange = useCallback(
    (coords: { lat: number; lon: number } | null) => {
      setSelectedCoords(coords)
    },
    []
  )

  return (
    <div className="relative w-full h-full">
      <Map
        center={initialCenter}
        zoom={initialZoom}
        pitchWithRotate={false}
        dragRotate={false}
      >
        <MapControls position="top-right" showZoom />

        <MapInteractionHandler
          onMapClick={onMapClick}
          isSelectionMode={isSelectionMode}
          isLoading={isLoading}
          isMobile={isMobile}
          selectedLocation={selectedLocation}
          onToggleSelectionMode={onToggleSelectionMode}
          onCoordsChange={handleCoordsChange}
        />

        {selectedLocation && (
          <MapMarker
            longitude={selectedLocation.lon}
            latitude={selectedLocation.lat}
          >
            <MarkerContent>
              <div className="h-4 w-4 rounded-full border-2 border-white bg-red-500 shadow-lg" />
            </MarkerContent>
          </MapMarker>
        )}
      </Map>

      {/* MapHelpMenu overlay - desktop only */}
      <div
        className="hidden md:block absolute bottom-4 left-4 z-10"
      >
        <MapHelpMenu
          selectedCoords={selectedCoords}
          isLoading={isLoading}
          isSelectionMode={isSelectionMode}
          onToggleSelectionMode={onToggleSelectionMode || (() => {})}
        />
      </div>
    </div>
  )
})
