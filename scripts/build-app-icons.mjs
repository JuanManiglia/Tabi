#!/usr/bin/env node
/**
 * Prepares the source assets that @capacitor/assets consumes to generate every
 * Android / iOS launcher icon + splash variant.
 *
 * Inputs (live in design/brand/, hand-painted in Pencil):
 *   design/brand/icon.png    — 1536×1024 PNG with the Tabi mark on transparent / off-white
 *   design/brand/splash.png  — 1536×1024 PNG, same artwork (we re-bake the background here)
 *
 * Outputs (written to ./assets, picked up by `npx capacitor-assets generate`):
 *   design/app-icons/icon-only.png        — 1024×1024, transparent, mark trimmed + centred
 *   design/app-icons/icon-background.png  — 1024×1024, solid brand color (adaptive-icon BG)
 *   design/app-icons/icon-foreground.png  — 1024×1024, mark on transparent, inset 22%
 *                                  (Android adaptive icons crop the outer 22%)
 *   design/app-icons/splash.png           — 2732×2732, brand-color BG, mark centred ~30%
 *   design/app-icons/splash-dark.png      — same as splash (we only ship a dark splash)
 *
 * Run with:   node scripts/build-app-icons.mjs
 */

import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const SRC_ICON   = resolve(ROOT, 'design/brand/icon.png')
const SRC_SPLASH = resolve(ROOT, 'design/brand/splash.png')
const OUT        = resolve(ROOT, 'design/app-icons')

const BRAND = { r: 0x0F, g: 0x0D, b: 0x0B, alpha: 1 }
const ICON_SIZE   = 1024
const SPLASH_SIZE = 2732

async function trimAndSquare(srcPath, outSize, paddingPct) {
  // 1. Trim transparent / near-white edges to get a tight bounding box.
  //    The source PNGs have alpha but also some off-white halo, so we trim by
  //    luminance threshold to catch both.
  const trimmed = sharp(srcPath).trim({ threshold: 10 })
  const { data, info } = await trimmed.toBuffer({ resolveWithObject: true })
  const longest = Math.max(info.width, info.height)
  const pad     = Math.round(longest * paddingPct)
  const canvas  = longest + pad * 2

  // 2. Centre the trimmed art on a transparent square canvas, then resize.
  const squared = await sharp({
    create: {
      width: canvas,
      height: canvas,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{
      input: data,
      left: Math.round((canvas - info.width)  / 2),
      top:  Math.round((canvas - info.height) / 2),
    }])
    .png()
    .toBuffer()

  return sharp(squared).resize(outSize, outSize).png().toBuffer()
}

async function solidSquare(size, color) {
  return sharp({
    create: { width: size, height: size, channels: 4, background: color },
  }).png().toBuffer()
}

async function composite(bgBuffer, fgBuffer, fgScale) {
  const bgMeta = await sharp(bgBuffer).metadata()
  const fgSize = Math.round(bgMeta.width * fgScale)
  const fg     = await sharp(fgBuffer).resize(fgSize, fgSize).png().toBuffer()
  const offset = Math.round((bgMeta.width - fgSize) / 2)
  return sharp(bgBuffer)
    .composite([{ input: fg, left: offset, top: offset }])
    .png()
    .toBuffer()
}

async function write(name, buf) {
  const path = resolve(OUT, name)
  await sharp(buf).toFile(path)
  console.log(`  ✓ ${name}`)
}

async function main() {
  await mkdir(OUT, { recursive: true })

  console.log('▸ icon-only.png (1024×1024, transparent, 6% padding)')
  const iconOnly = await trimAndSquare(SRC_ICON, ICON_SIZE, 0.06)
  await write('icon-only.png', iconOnly)

  console.log('▸ icon-background.png (1024×1024, brand color fill)')
  const iconBg = await solidSquare(ICON_SIZE, BRAND)
  await write('icon-background.png', iconBg)

  // Android adaptive icons crop the outer 22% of the foreground. We inset the
  // mark by ~26% so it survives the system mask on every launcher shape.
  console.log('▸ icon-foreground.png (1024×1024, transparent, 26% inset)')
  const iconFg = await trimAndSquare(SRC_ICON, ICON_SIZE, 0.26)
  await write('icon-foreground.png', iconFg)

  console.log('▸ splash.png (2732×2732, brand BG + mark @ 30%)')
  const splashBg   = await solidSquare(SPLASH_SIZE, BRAND)
  const splashMark = await trimAndSquare(SRC_SPLASH, ICON_SIZE, 0.06)
  const splash     = await composite(splashBg, splashMark, 0.30)
  await write('splash.png', splash)

  console.log('▸ splash-dark.png (same artwork, dark mode)')
  await write('splash-dark.png', splash)

  console.log('\nDone. Run `npm run native:assets` to fan these out into\n' +
              'android/app/src/main/res/mipmap-* and the iOS asset catalog.')
}

main().catch(err => {
  console.error('FAILED:', err)
  process.exit(1)
})
