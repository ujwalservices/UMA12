import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTextForSpeech, formatMicError, pickBestIndianFemaleVoice } from './voiceEngine';

test('picks Indian Hindi female voice over male and generic voices for Hinglish', () => {
  const voices = [
    { name: 'Microsoft Ravi - English (India)', lang: 'en-IN' },
    { name: 'Microsoft David - English (United States)', lang: 'en-US' },
    { name: 'Google हिन्दी', lang: 'hi-IN' },
    { name: 'Microsoft Swara Online (Natural) - Hindi (India)', lang: 'hi-IN' },
  ];
  const picked = pickBestIndianFemaleVoice(voices, 'hinglish');
  assert.equal(picked?.name, 'Microsoft Swara Online (Natural) - Hindi (India)');
});

test('picks Indian English female voice over Hindi when language is en-IN', () => {
  const voices = [
    { name: 'Microsoft Prabhat Online (Natural) - English (India)', lang: 'en-IN' },
    { name: 'Microsoft Neerja Online (Natural) - English (India)', lang: 'en-IN' },
    { name: 'Google हिन्दी', lang: 'hi-IN' },
  ];
  const picked = pickBestIndianFemaleVoice(voices, 'en-IN');
  assert.equal(picked?.name, 'Microsoft Neerja Online (Natural) - English (India)');
});

test('cleans markdown, code blocks, urls, and symbols cleanly for speech', () => {
  const cleaned = cleanTextForSpeech('**Hello Ujwal!** Check [guide](https://example.com) ```const x=1;``` · Done!');
  assert.equal(cleaned.includes('**'), false);
  assert.equal(cleaned.includes('https://'), false);
  assert.equal(cleaned.includes('Code block screen par ready hai.'), true);
});

test('translates speech recognition error codes into clear Hinglish guidance', () => {
  assert.match(formatMicError('not-allowed'), /Microphone Allow/i);
  assert.match(formatMicError('no-speech'), /awaaz sunai nahi/i);
  assert.equal(formatMicError('aborted'), '');
});
