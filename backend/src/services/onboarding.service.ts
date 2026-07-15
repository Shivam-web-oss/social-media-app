import { onboardingRepository } from '../repositories/onboarding.repository.js';
import { matchingEngine } from './matching.service.js';
import { NotFoundError } from '../utils/errors.js';
import type { OnboardingStepData } from '../types/index.js';

export class OnboardingService {
  async getProgress(userId: number) {
    const progress = await onboardingRepository.getProgress(userId);

    if (!progress) {
      throw new NotFoundError('Onboarding progress');
    }

    return progress;
  }

  async saveProgress(userId: number, currentStep: number) {
    const progress = await this.getProgress(userId);

    return await onboardingRepository.updateProgress(userId, {
      currentStep,
      lastCompletedStep: Math.max(progress.lastCompletedStep, currentStep - 1),
    });
  }

  async saveOnboardingData(userId: number, stepData: OnboardingStepData) {
    // Save based on step
    const step = stepData.step;
    let needsVectorRefresh = false;

    switch (step) {
      case 0: // Profile
        await onboardingRepository.saveUserProfile(userId, {
          name: stepData.name,
          dob: stepData.dob ? new Date(stepData.dob) : undefined,
          genderId: stepData.genderId,
          city: stepData.city,
          state: stepData.state,
          country: stepData.country,
          bio: stepData.bio,
          avatarId: stepData.avatarId,
        });
        break;

      case 1: // Interests
        await onboardingRepository.saveUserInterests(userId, stepData.interestIds);
        needsVectorRefresh = true;
        break;

      case 2: // Values
        await onboardingRepository.saveUserValues(userId, stepData.valueIds);
        needsVectorRefresh = true;
        break;

      case 3: // Personality
        await onboardingRepository.savePersonalityScores(userId, stepData.traits);
        needsVectorRefresh = true;
        break;

      case 4: // Lifestyle
        await onboardingRepository.saveLifestyleResponses(userId, stepData.responses);
        needsVectorRefresh = true;
        break;

      case 5: // Communication Styles
        await onboardingRepository.saveCommunicationStyles(userId, stepData.communicationStyleIds);
        needsVectorRefresh = true;
        break;

      case 6: // Match Preferences
        await onboardingRepository.saveMatchPreferences(userId, stepData.preferences);
        await onboardingRepository.savePreferredGenders(
          userId,
          stepData.preferences.preferredGenders || []
        );
        break;

      default:
        throw new NotFoundError('Onboarding step');
    }

    if (needsVectorRefresh) {
      // Run in background or wait? Let's wait to ensure consistency
      await matchingEngine.refreshUserVectors(userId);
    }

    // Update progress
    return await this.saveProgress(userId, step + 1);
  }

  async completeOnboarding(userId: number) {
    return await onboardingRepository.completeOnboarding(userId);
  }

  async getOnboardingFlow() {
    return await onboardingRepository.getOnboardingSteps();
  }

  async isOnboardingComplete(userId: number): Promise<boolean> {
    const progress = await this.getProgress(userId);
    return progress.completed;
  }
}

export const onboardingService = new OnboardingService();
