import React from 'react'

const sizeMap = {
  sm: 'h-5 w-5 border-2',
  md: 'h-8 w-8 border-2',
  lg: 'h-12 w-12 border-4',
}

const LoadingSpinner = ({ size = 'md' }) => {
  const cls = sizeMap[size] || sizeMap.md
  return (
    <div className="flex items-center justify-center">
      <div
        className={`${cls} rounded-full border-navy-200 border-t-navy-800 animate-spin`}
        role="status"
        aria-label="Loading"
      />
    </div>
  )
}

export default LoadingSpinner
