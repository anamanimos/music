import { useState } from 'react'
import { Card, CardContent, Typography, useMediaQuery } from '@material-ui/core'
import { makeStyles } from '@material-ui/core/styles'
import { useTranslate } from 'react-admin'
import Lightbox from 'react-image-lightbox'
import 'react-image-lightbox/style.css'
import {
  CollapsibleComment,
  DurationField,
  ImageUploadOverlay,
  LoveButton,
  SizeField,
  isWritable,
  OverflowTooltip,
} from '../common'
import subsonic from '../subsonic'
import { Artwork } from '../common/Artwork'

const useStyles = makeStyles(
  (theme) => ({
    root: {
      width: '100%',
      maxWidth: '100%',
      minWidth: 0,
      boxSizing: 'border-box',
      background:
        'radial-gradient(ellipse 80% 210px at 14% 0%, rgba(255, 102, 0, 0.16), transparent 72%), linear-gradient(165deg, rgba(28, 28, 32, 0.8) 0%, rgba(14, 14, 17, 0.92) 100%)',
      backdropFilter: 'blur(22px) saturate(145%)',
      WebkitBackdropFilter: 'blur(22px) saturate(145%)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: 16,
      boxShadow:
        '0 20px 50px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      padding: 22,
      [theme.breakpoints.down('xs')]: {
        padding: 14,
        borderRadius: 14,
      },
    },
    cardContents: {
      display: 'flex',
      alignItems: 'center',
      gap: 22,
      minWidth: 0,
      [theme.breakpoints.down('xs')]: {
        gap: 14,
        alignItems: 'flex-start',
      },
    },
    details: {
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      minWidth: 0,
    },
    content: {
      padding: '0 !important',
      minWidth: 0,
    },
    coverParent: {
      width: 164,
      height: 164,
      minWidth: 164,
      borderRadius: 12,
      overflow: 'hidden',
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      boxShadow: '0 14px 34px rgba(0, 0, 0, 0.52)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      flexShrink: 0,
      [theme.breakpoints.up('lg')]: {
        height: 196,
        width: 196,
        minWidth: 196,
      },
      [theme.breakpoints.down('xs')]: {
        height: 108,
        width: 108,
        minWidth: 108,
        borderRadius: 10,
      },
    },
    cover: {
      objectFit: 'cover',
      cursor: 'pointer',
      display: 'block',
      width: '100%',
      height: '100%',
      backgroundColor: 'transparent',
      transition: 'opacity 0.3s ease-in-out, transform 0.25s ease',
      '&:hover': {
        transform: 'scale(1.02)',
      },
    },
    eyebrow: {
      fontFamily: '"Instrument Sans", sans-serif',
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      color: '#FF6600',
      marginBottom: 4,
    },
    title: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 800,
      letterSpacing: '-0.02em',
      lineHeight: 1.2,
      color: '#FFFFFF',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      wordBreak: 'break-word',
      minWidth: 0,
      display: '-webkit-box',
      WebkitLineClamp: 2,
      WebkitBoxOrient: 'vertical',
    },
    titleRow: {
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      minWidth: 0,
    },
    loveButton: {
      flexShrink: 0,
    },
    ownerLine: {
      marginTop: 6,
      fontFamily: '"Instrument Sans", sans-serif',
      fontSize: 13,
      fontWeight: 500,
      color: 'rgba(255, 255, 255, 0.72)',
    },
    stats: {
      marginTop: 8,
      marginBottom: 0,
      fontFamily: '"Spline Sans Mono", monospace',
      fontVariantNumeric: 'tabular-nums',
      fontSize: 12.5,
      color: '#A3A3A3',
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
  }),
  {
    name: 'NDPlaylistDetails',
  },
)

const PlaylistDetails = (props) => {
  const { record = {} } = props
  const translate = useTranslate()
  const classes = useStyles()
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('lg'))
  const [isLightboxOpen, setLightboxOpen] = useState(false)

  const fullImageUrl = subsonic.getCoverArtUrl(record)

  return (
    <Card className={classes.root} elevation={0}>
      <div className={classes.cardContents}>
        <div className={classes.coverParent}>
          <Artwork
            record={record}
            square
            fit="cover"
            className={classes.cover}
            title={record.name}
            onClick={() => setLightboxOpen(true)}
          />
          {isWritable(record.ownerId) && (
            <ImageUploadOverlay
              entityType="playlist"
              entityId={record.id}
              hasUploadedImage={!!record.uploadedImage}
            />
          )}
        </div>
        <div className={classes.details}>
          <CardContent className={classes.content}>
            <div className={classes.eyebrow}>Playlist</div>
            <div className={classes.titleRow}>
              <OverflowTooltip title={record.name || ''}>
                <Typography
                  variant={isDesktop ? 'h4' : 'h6'}
                  className={classes.title}
                >
                  {record.name || translate('ra.page.loading')}
                </Typography>
              </OverflowTooltip>
              <LoveButton
                className={classes.loveButton}
                record={record}
                resource={'playlist'}
                size={isDesktop ? 'default' : 'small'}
                aria-label="love"
                color="primary"
              />
            </div>
            {record.ownerName && (
              <div className={classes.ownerLine}>By {record.ownerName}</div>
            )}
            <Typography component="div" className={classes.stats}>
              {record.songCount ? (
                <span>
                  {record.songCount}{' '}
                  {translate('resources.song.name', {
                    smart_count: record.songCount,
                  })}
                  {' · '}
                  <DurationField record={record} source={'duration'} />
                  {' · '}
                  <SizeField record={record} source={'size'} />
                </span>
              ) : (
                <span>0 {translate('resources.song.name', { smart_count: 0 })}</span>
              )}
            </Typography>
            <CollapsibleComment record={record} />
          </CardContent>
        </div>
      </div>
      {isLightboxOpen && (
        <Lightbox
          imagePadding={50}
          animationDuration={200}
          imageTitle={record.name}
          mainSrc={fullImageUrl}
          onCloseRequest={() => setLightboxOpen(false)}
        />
      )}
    </Card>
  )
}

export default PlaylistDetails
