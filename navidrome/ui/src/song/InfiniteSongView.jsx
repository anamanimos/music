import React, {
  cloneElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useSelector } from 'react-redux'
import {
  ListContextProvider,
  useDataProvider,
  useListContext,
} from 'react-admin'
import { Button, CircularProgress, makeStyles } from '@material-ui/core'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const BATCH_SIZE = 40

const useStyles = makeStyles({
  footer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: '18px 16px 22px',
    borderTop: '1px solid rgba(255, 255, 255, 0.06)',
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
  },
  rowStatus: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  counter: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontVariantNumeric: 'tabular-nums',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.56)',
  },
  loadMoreBtn: {
    borderRadius: 9999,
    textTransform: 'none',
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontWeight: 600,
    fontSize: 12,
    padding: '5px 16px',
    color: STUDIO_TOKENS.primary,
    borderColor: 'rgba(255, 102, 0, 0.4)',
    backgroundColor: 'rgba(255, 102, 0, 0.08)',
    '&:hover': {
      backgroundColor: 'rgba(255, 102, 0, 0.16)',
      borderColor: STUDIO_TOKENS.primary,
    },
  },
})

export const InfiniteSongView = ({ children, ...rest }) => {
  const classes = useStyles()
  const ctx = useListContext()
  const dataProvider = useDataProvider()
  const reduxSongData = useSelector(
    (state) => state.admin?.resources?.song?.data || {},
  )

  const [extraIds, setExtraIds] = useState([])
  const [extraData, setExtraData] = useState({})
  const [nextPage, setNextPage] = useState(2)
  const [loadingMore, setLoadingMore] = useState(false)
  const [exhausted, setExhausted] = useState(false)

  const sentinelRef = useRef(null)
  const fetchingRef = useRef(false)
  const activeQueryKeyRef = useRef('')

  const queryKey = useMemo(
    () =>
      JSON.stringify({
        sort: ctx.currentSort,
        filter: ctx.filterValues,
        perPage: ctx.perPage,
        version: ctx.version,
      }),
    [ctx.currentSort, ctx.filterValues, ctx.perPage, ctx.version],
  )

  // Always start infinite scroll from page 1 even if URL query previously had page > 1
  useEffect(() => {
    if (ctx.page > 1 && typeof ctx.setPage === 'function') {
      ctx.setPage(1)
    }
  }, [ctx.page, ctx.setPage])

  // Reset accumulated pages when sort/filter/perPage changes
  useEffect(() => {
    activeQueryKeyRef.current = queryKey
    fetchingRef.current = false
    setExtraIds([])
    setExtraData({})
    setNextPage(2)
    setLoadingMore(false)
    setExhausted(false)
  }, [queryKey])

  const combinedIds = useMemo(() => {
    const baseIds = Array.isArray(ctx.ids) ? ctx.ids : []
    if (!extraIds.length) return baseIds
    const seen = new Set(baseIds)
    const merged = [...baseIds]
    for (const id of extraIds) {
      if (!seen.has(id)) {
        seen.add(id)
        merged.push(id)
      }
    }
    return merged
  }, [ctx.ids, extraIds])

  const combinedData = useMemo(() => {
    const baseData = ctx.data || {}
    const out = { ...extraData, ...baseData }
    for (const id of combinedIds) {
      if (reduxSongData[id]) {
        out[id] = reduxSongData[id]
      }
    }
    return out
  }, [extraData, ctx.data, combinedIds, reduxSongData])

  const total = ctx.total || 0
  const hasMore = !exhausted && total > 0 && combinedIds.length < total

  const loadNextPage = useCallback(async () => {
    if (fetchingRef.current || !hasMore || ctx.loading) return
    fetchingRef.current = true
    setLoadingMore(true)
    const requestQueryKey = activeQueryKeyRef.current
    const pageSize = ctx.perPage || BATCH_SIZE

    try {
      const res = await dataProvider.getList('song', {
        pagination: { page: nextPage, perPage: pageSize },
        sort: ctx.currentSort || { field: 'title', order: 'ASC' },
        filter: ctx.filterValues || {},
      })

      if (activeQueryKeyRef.current !== requestQueryKey) return

      const rows = Array.isArray(res?.data) ? res.data : []
      if (rows.length === 0) {
        setExhausted(true)
        return
      }

      setExtraIds((prev) => {
        const seen = new Set(prev)
        const next = [...prev]
        for (const r of rows) {
          if (r?.id && !seen.has(r.id)) {
            seen.add(r.id)
            next.push(r.id)
          }
        }
        return next
      })

      setExtraData((prev) => {
        const next = { ...prev }
        for (const r of rows) {
          if (r?.id) next[r.id] = r
        }
        return next
      })

      setNextPage((p) => p + 1)
      if (rows.length < pageSize) {
        setExhausted(true)
      }
    } catch {
      // Allow retry cleanly via scroll or manual button
    } finally {
      if (activeQueryKeyRef.current === requestQueryKey) {
        fetchingRef.current = false
        setLoadingMore(false)
      }
    }
  }, [
    hasMore,
    ctx.loading,
    ctx.perPage,
    ctx.currentSort,
    ctx.filterValues,
    dataProvider,
    nextPage,
  ])

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return undefined
    const node = sentinelRef.current
    if (!node) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadNextPage()
        }
      },
      { root: null, rootMargin: '420px 0px', threshold: 0 },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loadNextPage, combinedIds.length])

  const mergedContext = useMemo(
    () => ({
      ...ctx,
      ids: combinedIds,
      data: combinedData,
      total,
    }),
    [ctx, combinedIds, combinedData, total],
  )

  return (
    <ListContextProvider value={mergedContext}>
      {React.isValidElement(children)
        ? cloneElement(children, {
            ...rest,
            ids: combinedIds,
            data: combinedData,
            total,
          })
        : children}

      {combinedIds.length > 0 && (
        <div ref={sentinelRef} className={classes.footer}>
          {hasMore ? (
            <>
              <div className={classes.rowStatus}>
                {loadingMore && (
                  <CircularProgress
                    size={18}
                    thickness={4}
                    style={{ color: STUDIO_TOKENS.primary }}
                  />
                )}
                <span>
                  {loadingMore ? 'Loading more songs...' : 'Scroll for more'}
                </span>
                <span className={classes.counter}>
                  {combinedIds.length} / {total}
                </span>
              </div>
              {!loadingMore && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={loadNextPage}
                  className={classes.loadMoreBtn}
                >
                  Load more
                </Button>
              )}
            </>
          ) : (
            <span className={classes.counter}>
              Showing all {combinedIds.length} songs
            </span>
          )}
        </div>
      )}
    </ListContextProvider>
  )
}
