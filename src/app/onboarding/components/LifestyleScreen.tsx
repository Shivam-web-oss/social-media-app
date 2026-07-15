import React from 'react';
import TraitsScreen from './TraitsScreen';

interface LifestyleScreenProps {
  selectedLifestyle: string[];
  onToggleLifestyle: (lifestyle: string) => void;
  options?: string[];
}

export default function LifestyleScreen({ selectedLifestyle, onToggleLifestyle, options = [] }: LifestyleScreenProps) {
  return (
    <TraitsScreen
      selectedTraits={selectedLifestyle}
      onToggleTrait={onToggleLifestyle}
      title="Describe your lifestyle."
      description="Select your top 5 options that best match your daily rhythm."
      options={options}
      maxSelections={5}
    />
  );
}
