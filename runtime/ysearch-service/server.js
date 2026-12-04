const http = require('http')
const yt = require('youtube-search-api')

const HOST = '127.0.0.1'
const PORT = parseInt(process.env.YSEARCH_PORT || '4534', 10)

const sendJson = (res, status, data) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(data))
}

const readJsonBody = (req) =>
  new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 1024 * 1024) {
        reject(new Error('Request body too large'))
      }
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })

const pickThumbnail = (thumb) => {
  if (!thumb) return ''
  const list = Array.isArray(thumb)
    ? thumb
    : Array.isArray(thumb.thumbnails)
      ? thumb.thumbnails
      : []
  if (!list.length) return ''
  return list[list.length - 1]?.url || list[0]?.url || ''
}

const normalizeItem = (item) => {
  const type = item.type || 'video'
  let url = ''
  if (type === 'video') {
    url = `https://www.youtube.com/watch?v=${item.id}`
  } else if (type === 'playlist') {
    url = `https://www.youtube.com/playlist?list=${item.id}`
  } else if (type === 'channel') {
    url = `https://www.youtube.com/channel/${item.id}`
  }

  return {
    id: item.id,
    type,
    title: item.title || '',
    channelTitle:
      item.channelTitle || item.shortBylineText?.runs?.[0]?.text || '',
    thumbnailUrl: pickThumbnail(item.thumbnail),
    lengthText: item.length?.simpleText || '',
    isLive: Boolean(item.isLive),
    videoCount: item.videoCount || '',
    url,
  }
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, `http://${HOST}:${PORT}`)
  const pathname = parsed.pathname

  try {
    if (req.method === 'GET' && pathname === '/health') {
      return sendJson(res, 200, { ok: true })
    }

    if (req.method === 'GET' && pathname === '/search') {
      const q = (parsed.searchParams.get('q') || '').trim()
      if (!q) {
        return sendJson(res, 200, { items: [], nextPage: null })
      }
      const typeParam = (parsed.searchParams.get('type') || 'all').toLowerCase()
      const limit = Math.min(
        Math.max(parseInt(parsed.searchParams.get('limit') || '20', 10) || 20, 1),
        50,
      )
      const withPlaylist = typeParam === 'all' || typeParam === 'playlist'
      const options =
        typeParam !== 'all' ? [{ type: typeParam }] : undefined

      const result = await yt.GetListByKeyword(
        q,
        withPlaylist,
        limit,
        options,
      )
      let items = (result.items || []).map(normalizeItem)
      if (typeParam !== 'all') {
        items = items.filter((item) => item.type === typeParam)
      }
      return sendJson(res, 200, {
        items,
        nextPage: result.nextPage || null,
      })
    }

    if (req.method === 'POST' && pathname === '/next') {
      const body = await readJsonBody(req)
      if (!body.nextPage) {
        return sendJson(res, 400, { error: 'nextPage is required' })
      }
      const limit = Math.min(Math.max(parseInt(body.limit || '20', 10) || 20, 1), 50)
      const result = await yt.NextPage(
        body.nextPage,
        Boolean(body.withPlaylist),
        limit,
      )
      let items = (result.items || []).map(normalizeItem)
      if (body.type && body.type !== 'all') {
        items = items.filter((item) => item.type === body.type)
      }
      return sendJson(res, 200, {
        items,
        nextPage: result.nextPage || null,
      })
    }

    if (req.method === 'GET' && pathname === '/video') {
      const id = (parsed.searchParams.get('id') || '').trim()
      if (!id) return sendJson(res, 400, { error: 'id is required' })
      const details = await yt.GetVideoDetails(id)
      return sendJson(res, 200, details)
    }

    if (req.method === 'GET' && pathname === '/playlist') {
      const id = (parsed.searchParams.get('id') || '').trim()
      if (!id) return sendJson(res, 400, { error: 'id is required' })
      const limit = Math.min(
        Math.max(parseInt(parsed.searchParams.get('limit') || '50', 10) || 50, 1),
        100,
      )
      const result = await yt.GetPlaylistData(id, limit)
      return sendJson(res, 200, {
        metadata: result.metadata || {},
        items: (result.items || []).map(normalizeItem),
      })
    }

    return sendJson(res, 404, { error: 'Not found' })
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'YouTube search error' })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`ysearch-service listening on http://${HOST}:${PORT}`)
})
