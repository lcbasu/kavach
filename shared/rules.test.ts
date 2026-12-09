import { describe, expect, it } from 'vitest'
import { normalize, scoreRules } from './rules.js'

describe('scoreRules', () => {
  it('catches a digital-arrest script in Hindi', () => {
    const r = scoreRules('मैं मुंबई क्राइम ब्रांच से इंस्पेक्टर बोल रहा हूँ। आप डिजिटल अरेस्ट में हैं। किसी को मत बताइए, कॉल मत काटिए।')
    expect(r.level).toBe('red')
    expect(r.pattern).toBe('digital_arrest')
  })

  it('catches a safe-account transfer in English', () => {
    const r = scoreRules('This is CBI. Transfer all your money to the RBI safe account for verification. Do not tell anyone.')
    expect(r.level).toBe('red')
  })

  it('stays green on an ordinary family call', () => {
    expect(scoreRules('हाँ बेटा, खाना खा लिया। संडे को वीडियो कॉल करेंगे, बच्चों को प्यार देना।').level).toBe('green')
  })

  it('normalizes nukta and chandrabindu so spellings match', () => {
    expect(normalize('हूँ ज़रूर')).toBe(normalize('हूं जरूर'))
  })
})
