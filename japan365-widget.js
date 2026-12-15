// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: camera;
// share-sheet-inputs: image, file-url;

// Japan 365 home-screen widget and share-sheet action.
// Share today's photo to this script, or run it as a small or medium widget.
// Do not set widget.url. A website opens Safari, and that copy of Japan 365
// has empty storage. A tap can open Scriptable only. Open the Home Screen icon.

const MAX_SIDE = 800
const PHOTO_NAME = "japan365-today.jpg"
const META_NAME = "japan365-today.json"
const NAVY = "#060936"
const CREAM = "#F4EFE4"
const RED = "#E23B3B"

function localDay(date) {
  const value = date || new Date()
  const month = String(value.getMonth() + 1).padStart(2, "0")
  const day = String(value.getDate()).padStart(2, "0")
  return value.getFullYear() + "-" + month + "-" + day
}

function nextMidnight() {
  const value = new Date()
  value.setHours(24, 0, 30, 0)
  return value
}

function fileStore() {
  try {
    const cloud = FileManager.iCloud()
    if (cloud.documentsDirectory()) return cloud
  } catch (error) {
    // iCloud is off. The local Scriptable folder is the fallback.
  }
  return FileManager.local()
}

async function fileReady(fm, path) {
  if (!fm.fileExists(path)) return false
  try {
    if (fm.isFileDownloaded(path)) return true
    await fm.downloadFileFromiCloud(path)
    return fm.isFileDownloaded(path)
  } catch (error) {
    return false
  }
}

function fitImage(image) {
  const width = image.size.width
  const height = image.size.height
  const longSide = Math.max(width, height)
  if (!longSide || longSide <= MAX_SIDE) return image
  const scale = MAX_SIDE / longSide
  const nextWidth = Math.max(1, Math.round(width * scale))
  const nextHeight = Math.max(1, Math.round(height * scale))
  const context = new DrawContext()
  context.opaque = true
  context.respectScreenScale = false
  context.size = new Size(nextWidth, nextHeight)
  context.drawImageInRect(image, new Rect(0, 0, nextWidth, nextHeight))
  return context.getImage()
}

function sleep(seconds) {
  return new Promise(function (resolve) {
    const timer = new Timer()
    timer.timeInterval = seconds
    timer.repeats = false
    timer.schedule(resolve)
  })
}

async function jpegData(fm, image) {
  if (typeof WebView === "undefined" || typeof Data === "undefined") return null
  const temp = fm.joinPath(fm.temporaryDirectory(), "japan365-widget-temp.png")
  fm.writeImage(temp, image)
  const png = Data.fromFile(temp)
  try {
    fm.remove(temp)
  } catch (error) {
    // A leftover temp file is harmless.
  }
  if (!png || !png.toBase64String) return null
  const view = new WebView()
  await view.loadHTML("<!doctype html><html><body></body></html>")
  const script = "var img=new Image();img.onload=function(){var c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0);document.body.setAttribute('data-jpeg',c.toDataURL('image/jpeg',0.72));};img.onerror=function(){document.body.setAttribute('data-jpeg','');};img.src='data:image/png;base64," + png.toBase64String() + "';"
  await view.evaluateJavaScript(script)
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const value = await view.evaluateJavaScript("document.body.getAttribute('data-jpeg') || ''")
    if (value && value.indexOf(",") !== -1) return Data.fromBase64String(value.split(",")[1])
    if (value === "") return null
    await sleep(0.08)
  }
  return null
}

function fileURLList() {
  if (args.fileURLs && args.fileURLs.length) return args.fileURLs
  if (args.fileURLS && args.fileURLS.length) return args.fileURLS
  return []
}

function pathFromURL(value) {
  const text = String(value)
  if (text.indexOf("file://") === 0) return decodeURIComponent(text.replace(/^file:\/\//, ""))
  return text
}

async function sharedImage() {
  if (args.images && args.images.length > 0) return args.images[0]
  const urls = fileURLList()
  for (let index = 0; index < urls.length; index += 1) {
    try {
      const path = pathFromURL(urls[index])
      const fromFile = Image.fromFile(path)
      if (fromFile) return fromFile
      const data = Data.fromFile(path)
      if (data) {
        const fromData = Image.fromData(data)
        if (fromData) return fromData
      }
    } catch (error) {
      // Try the next shared file.
    }
  }
  return null
}

async function saveToday(image) {
  const fm = fileStore()
  const directory = fm.documentsDirectory()
  const photoPath = fm.joinPath(directory, PHOTO_NAME)
  const metaPath = fm.joinPath(directory, META_NAME)
  const fitted = fitImage(image)
  const jpeg = await jpegData(fm, fitted)
  if (jpeg) fm.write(photoPath, jpeg)
  else fm.writeImage(photoPath, fitted)
  fm.writeString(metaPath, JSON.stringify({ date: localDay(new Date()) }))
}

async function readTodayPhoto() {
  const fm = fileStore()
  const directory = fm.documentsDirectory()
  const metaPath = fm.joinPath(directory, META_NAME)
  const photoPath = fm.joinPath(directory, PHOTO_NAME)
  if (!(await fileReady(fm, metaPath))) return null
  let meta = null
  try {
    meta = JSON.parse(fm.readString(metaPath))
  } catch (error) {
    return null
  }
  if (!meta || meta.date !== localDay(new Date())) return null
  if (!(await fileReady(fm, photoPath))) return null
  try {
    return Image.fromFile(photoPath)
  } catch (error) {
    return null
  }
}

function baseWidget() {
  const widget = new ListWidget()
  widget.refreshAfterDate = nextMidnight()
  return widget
}

function openedFromWidgetTap() {
  const params = args.queryParameters || {}
  if (params.widget || params.from === "widget" || params.tap) return true
  const parameter = args.widgetParameter
  if (config.runsInApp && parameter != null && String(parameter) !== "") return true
  // With no widget.url, a Home Screen tap runs the script in Scriptable.
  return config.runsInApp === true && config.runsInWidget !== true && config.runsInActionExtension !== true
}

async function tellOpenHomeScreen() {
  const alert = new Alert()
  alert.title = "Japan 365"
  alert.message = "Open Japan 365 from your Home Screen"
  alert.addAction("OK")
  await alert.present()
}

function reminderWidget() {
  const widget = baseWidget()
  const family = config.widgetFamily
  const small = family === "small" || family === "accessoryCircular" || family === "accessoryRectangular"
  widget.backgroundColor = new Color(NAVY)
  widget.setPadding(small ? 12 : 16, 12, 12, 12)
  const mark = widget.addText("Japan 365")
  mark.textColor = new Color(RED)
  mark.font = Font.boldSystemFont(small ? 11 : 13)
  mark.centerAlignText()
  widget.addSpacer(6)
  const symbol = SFSymbol.named("camera.fill")
  const icon = widget.addImage(symbol.image)
  icon.tintColor = new Color(CREAM)
  icon.imageSize = new Size(small ? 28 : 36, small ? 28 : 36)
  icon.centerAlignImage()
  widget.addSpacer(8)
  const title = widget.addText("Take today's picture")
  title.textColor = new Color(CREAM)
  title.font = Font.semiboldSystemFont(small ? 13 : 17)
  title.centerAlignText()
  title.minimumScaleFactor = 0.65
  widget.addSpacer(4)
  const hint = widget.addText("Then tap Update widget in Japan 365")
  hint.textColor = new Color(CREAM, 0.82)
  hint.font = Font.systemFont(small ? 10 : 12)
  hint.centerAlignText()
  hint.minimumScaleFactor = 0.55
  widget.addSpacer()
  return widget
}

function photoWidget(image) {
  const widget = baseWidget()
  widget.backgroundImage = image
  widget.setPadding(0, 0, 0, 0)
  const stack = widget.addStack()
  stack.layoutVertically()
  stack.addSpacer()
  const label = stack.addText("Today")
  label.font = Font.semiboldSystemFont(12)
  label.textColor = new Color("#FFFFFF", 0.95)
  label.shadowColor = new Color("#000000", 0.55)
  label.shadowRadius = 3
  label.shadowOffset = new Point(0, 1)
  stack.setPadding(0, 10, 8, 10)
  return widget
}

async function showWidget(widget) {
  if (config.runsInWidget) {
    Script.setWidget(widget)
    return
  }
  if (config.widgetFamily === "small") await widget.presentSmall()
  else if (config.widgetFamily === "large") await widget.presentLarge()
  else await widget.presentMedium()
}

async function confirm(message) {
  const alert = new Alert()
  alert.title = "Japan 365"
  alert.message = message
  alert.addAction("OK")
  await alert.present()
}

async function run() {
  if (!config.runsInWidget) {
    const incoming = await sharedImage()
    if (incoming) {
      try {
        await saveToday(incoming)
        await confirm("Saved for today's widget.")
      } catch (error) {
        await confirm("Could not save that photo.")
      }
      return
    }
    if (openedFromWidgetTap()) {
      await tellOpenHomeScreen()
      return
    }
    Script.complete()
    return
  }
  let photo = null
  try {
    photo = await readTodayPhoto()
  } catch (error) {
    photo = null
  }
  await showWidget(photo ? photoWidget(photo) : reminderWidget())
}

try {
  await run()
} catch (error) {
  if (config.runsInWidget) Script.setWidget(reminderWidget())
  else await confirm("Something went wrong.")
}
Script.complete()
