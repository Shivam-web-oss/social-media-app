'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import OnboardingLayoutUI from './OnboardingLayoutUI';
import ProfileScreen from './ProfileScreen';
import WelcomeScreen from './WelcomeScreen';
import IntentScreen from './IntentScreen';
import TraitsScreen from './TraitsScreen';
import HobbiesScreen from './HobbiesScreen';
import LifestyleScreen from './LifestyleScreen';
import CommunicationScreen from './CommunicationScreen';
import ValuesScreen from './ValuesScreen';
import DiscoveryPreferencesScreen from './DiscoveryPreferencesScreen';
import ReviewScreen from './ReviewScreen';
import VibeReadyScreen from './VibeReadyScreen';
import LocationScreen from './LocationScreen';
import PersonalityScreen from './PersonalityScreen';

interface OnboardingWizardProps {
  user: {
    id: number;
    phoneNumber: string | null;
    email: string | null;
    profile: {
      name: string | null;
      anonymousUsername: string | null;
      dob: string | null;
      gender: string | null;
      city?: string;
      state?: string;
      country?: string;
    } | null;
  };
}

export default function OnboardingWizard({ user }: OnboardingWizardProps) {
  const router = useRouter();
  
  // Navigation State
  const [step, setStep] = useState(0);
  const totalSteps = 12;
  const progress = (step / (totalSteps - 1)) * 100;
  
  // UI State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState<{
    hobbies: string[];
    traits: string[];
    values: { id: string; label: string; icon: string }[];
    lifestyle: string[];
    communication: string[];
    genders: string[];
    personalityTraits: { id: string; name: string; leftLabel: string; rightLabel: string }[];
  } | null>(null);

  // Identity State
  const [bio, setBio] = useState('');
  const [profilePicture, setProfilePicture] = useState('');
  const [avatarIndex, setAvatarIndex] = useState<number | null>(null);
  const [dob] = useState(user.profile?.dob || '');
  const [gender] = useState(user.profile?.gender || 'Other');
  const [userName, setUserName] = useState(user.profile?.name || user.profile?.anonymousUsername || '');
  // Location State
  const [location, setLocation] = useState({
    city: (user.profile as any)?.city || '',
    state: (user.profile as any)?.state || '',
    country: (user.profile as any)?.country || ''
  });

  // Discovery State
  const [intent, setIntent] = useState<string | null>(null);

  // Style State
  const [personality, setPersonality] = useState<Record<string, number>>({});
  const [traits, setTraits] = useState<string[]>([]);
  const [hobbies, setHobbies] = useState<string[]>([]);
  const [values, setValues] = useState<string[]>([]);
  const [lifestyle, setLifestyle] = useState<string[]>([]);
  const [communication, setCommunication] = useState<string[]>([]);

  // Discovery Preferences State
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(30);
  const [distance, setDistance] = useState(50);
  const [preferredGenders, setPreferredGenders] = useState<string[]>(['Everyone']);
  console.log("meta =", meta);
  useEffect(() => {
    async function fetchMeta() {
      try {
        const res = await fetch('/api/onboarding/meta');
        const data = await res.json();
        if (data.success) {
          setMeta(data.data);
          
          // Initialize personality state with defaults from DB traits
          const initialPersonality: Record<string, number> = {};
          data.data.personalityTraits.forEach((trait: any) => {
            initialPersonality[trait.name] = 50;
          });
          setPersonality(initialPersonality);
        }
      } catch (err) {
        console.error('Failed to fetch onboarding meta:', err);
      }
    }
    fetchMeta();
  }, []);

  // Computed Active Tab
  let activeTab: 'Identity' | 'Discovery' | 'Style' | 'Finish' = 'Identity';
  if (step <= 2) activeTab = 'Identity';
  else if (step >= 3 && step <= 4) activeTab = 'Discovery';
  else if (step >= 5 && step <= 9) activeTab = 'Style';
  else activeTab = 'Finish';

  // Toggle Handlers
  const toggleArrayItem = (setter: React.Dispatch<React.SetStateAction<string[]>>, item: string) => {
    setter(prev => {
      if (item === 'Everyone') {
        return prev.includes('Everyone') ? [] : ['Everyone'];
      }
      
      const newArr = prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item];
      return newArr.filter(i => i !== 'Everyone');
    });
  };

  // Validation before next step
  const canProceed = () => {
    if (step === 0) return true;
    if (step === 1) return true;
    if (step === 2 && (!location.city || !location.country)) return false;
    if (step === 3 && !intent) return false;
    if (step === 4 && preferredGenders.length === 0) return false;
    if (step === 5) return true; // Personality sliders always have values
    if (step === 6 && hobbies.length !== 5) return false;
    if (step === 7 && values.length !== 5) return false;
    if (step === 8 && lifestyle.length !== 5) return false;
    if (step === 9 && communication.length !== 3) return false;
    return true;
  };

  const handleNext = async () => {
    setError('');
    
    // If it's the review step (10), submit to API
    if (step === 10) {
      await handleSubmit();
      return;
    }
    
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    setError('');
    if (step > 0) setStep(prev => prev - 1);
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    
    try {
      const payload = {
        fullName: userName || user.profile?.name || user.profile?.anonymousUsername || 'User',
        bio,
        profilePicture,
        dob,
        gender,
        city: location.city,
        state: location.state,
        country: location.country,
        hobbies,
        traits,
        personality,
        values,
        lifestyle,
        communication,
        preference: {
          lookingFor: intent || 'Friendship',
          minAge,
          maxAge,
          distance,
          preferredGenders: preferredGenders.length ? preferredGenders : ['Everyone']
        }
      };

      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data.success) {
        setStep(11); // Show final vibe ready screen
      } else {
        const errorMsg = Array.isArray(data.error?.message) 
          ? data.error.message.map((err: any) => err.message).join(', ')
          : data.error?.message || 'Failed to complete onboarding';
        setError(errorMsg);
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return 0;
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  return (
    <OnboardingLayoutUI
      progress={progress}
      timeRemaining={`${Math.max(1, 6 - Math.floor(step / 2))} min`}
      activeTab={activeTab}
      onNext={step < 11 ? handleNext : undefined}
      onBack={step > 0 && step < 11 ? handleBack : undefined}
      canProceed={canProceed()}
      isSaving={loading}
      userName={userName || user.profile?.name || user.profile?.anonymousUsername || 'User'}
      userLocation={location.city && location.country ? `${location.city}, ${location.country}` : 'Setting up...'}
      userAge={calculateAge(user.profile?.dob || '') || 21}
      userTrait={traits[0] || hobbies[0] || 'Vibe Seeker'}
      avatarUrl={profilePicture}
    >
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-error-container text-on-error-container text-sm text-center border border-error/20">
          {error}
        </div>
      )}

      {step === 0 && (
        <ProfileScreen
          bio={bio}
          onChangeBio={setBio}
          profilePicture={profilePicture}
          onChangeProfilePicture={setProfilePicture}
          avatarIndex={avatarIndex}
          onChangeAvatarIndex={setAvatarIndex}
          userName={userName}
          onChangeUserName={setUserName}
        />
      )}

      {step === 1 && (
        <WelcomeScreen onStart={handleNext} />
      )}

      {step === 2 && (
        <LocationScreen
          city={location.city}
          state={location.state}
          country={location.country}
          onChangeLocation={setLocation}
        />
      )}

      {step === 3 && (
        <IntentScreen 
          selectedIntent={intent} 
          onSelectIntent={setIntent} 
        />
      )}

      {step === 4 && (
        <DiscoveryPreferencesScreen
          minAge={minAge}
          maxAge={maxAge}
          distance={distance}
          preferredGenders={preferredGenders}
          onChangeMinAge={setMinAge}
          onChangeMaxAge={setMaxAge}
          onChangeDistance={setDistance}
          onToggleGender={(g) => toggleArrayItem(setPreferredGenders, g)}
          genderOptions={meta?.genders || ['Man', 'Woman', 'Non-binary', 'Everyone']}
        />
      )}

      {step === 5 && (
        <PersonalityScreen 
          personality={personality}
          spectrums={meta?.personalityTraits.map(t => ({
            key: t.name,
            left: t.leftLabel,
            right: t.rightLabel
          })) || []}
          onChange={(key, val) => setPersonality(prev => ({ ...prev, [key]: val }))}
        />
      )}

      {step === 6 && (
        <HobbiesScreen 
          selectedHobbies={hobbies} 
          onToggleHobby={(h) => toggleArrayItem(setHobbies, h)} 
          options={meta?.hobbies || []}
        />

      )}

      {step === 7 && (
        <ValuesScreen 
          selectedValues={values} 
          onToggleValue={(v) => toggleArrayItem(setValues, v)} 
          options={meta?.values || []}
        />
      )}

      {step === 8 && (
        <LifestyleScreen 
          selectedLifestyle={lifestyle} 
          onToggleLifestyle={(l) => toggleArrayItem(setLifestyle, l)} 
          options={meta?.lifestyle || []}
        />
      )}

      {step === 9 && (
        <CommunicationScreen 
          selectedStyles={communication} 
          onToggleStyle={(c) => toggleArrayItem(setCommunication, c)} 
          options={meta?.communication || []}
        />
      )}

      {step === 10 && (
        <ReviewScreen
          traits={traits}
          hobbies={hobbies}
          values={values}
          lifestyle={lifestyle}
          communication={communication}
          onJumpToStep={(s) => setStep(s)}
        />
      )}

      {step === 11 && (
        <VibeReadyScreen
          traits={traits}
          hobbies={hobbies}
          communication={communication}
          onConfirm={() => router.push('/dashboard')}
          onBack={() => setStep(10)}
        />
      )}
    </OnboardingLayoutUI>
  );
}
