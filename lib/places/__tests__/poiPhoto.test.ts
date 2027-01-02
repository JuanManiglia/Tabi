import { describe, expect, it } from 'vitest'
import { parseImageInfo, parseP18 } from '../poiPhoto'

const info = (imageinfo: unknown) => ({ query: { pages: { '123': { title: 'File:A.jpg', imageinfo: [imageinfo] } } } })

describe('parseP18', () => {
  it('añade el prefijo File:', () => {
    expect(parseP18({ claims: { P18: [{ mainsnak: { datavalue: { value: 'Yasaka.jpg' } } }] } })).toBe('File:Yasaka.jpg')
  })
  it('tolera basura', () => {
    for (const junk of [null, 'x', {}, { claims: [] }, { claims: { P18: [] } }, { claims: { P18: [{ mainsnak: {} }] } }]) {
      expect(parseP18(junk)).toBeNull()
    }
  })
})

describe('parseImageInfo', () => {
  it('lee miniatura, autor sin HTML y licencia', () => {
    const json = info({
      thumburl: 'https://upload.wikimedia.org/a/330px-A.jpg',
      extmetadata: { Artist: { value: '<a href="//x">Ana &amp; Luis</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } },
    })
    expect(parseImageInfo(json)).toEqual({ url: 'https://upload.wikimedia.org/a/330px-A.jpg', author: 'Ana & Luis', license: 'CC BY-SA 4.0' })
  })
  it('recorta el autor y admite que falte el crédito', () => {
    const long = parseImageInfo(info({ thumburl: 'https://u/a.jpg', extmetadata: { Artist: { value: 'x'.repeat(90) } } }))
    expect(long?.author).toHaveLength(60)
    expect(parseImageInfo(info({ thumburl: 'https://u/a.jpg' }))).toEqual({ url: 'https://u/a.jpg', author: null, license: null })
  })
  it('tolera basura', () => {
    for (const junk of [null, 3, {}, { query: { pages: { '-1': { missing: '' } } } }, info({}), info(null)]) {
      expect(parseImageInfo(junk)).toBeNull()
    }
  })
})
