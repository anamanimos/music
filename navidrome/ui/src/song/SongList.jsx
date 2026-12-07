import { useMemo } from 'react'
import {
  AutocompleteArrayInput,
  Filter,
  FunctionField,
  NumberField,
  ReferenceArrayInput,
  SearchInput,
  TextField,
  useTranslate,
  NullableBooleanInput,
  usePermissions,
} from 'react-admin'
import { useMediaQuery } from '@material-ui/core'
import FavoriteIcon from '@material-ui/icons/Favorite'
import {
  DateField,
  DurationField,
  List,
  SongContextMenu,
  SongDatagrid,
  SongInfo,
  SongTitleField,
  SongSimpleList,
  RatingField,
  useResourceRefresh,
  ArtistLinkField,
  PathField,
} from '../common'
import { useDispatch } from 'react-redux'
import { makeStyles } from '@material-ui/core/styles'
import FavoriteBorderIcon from '@material-ui/icons/FavoriteBorder'
import { setTrack } from '../actions'
import { SongListActions } from './SongListActions'
import { InfiniteSongView } from './InfiniteSongView'
import { AlbumLinkField } from './AlbumLinkField'
import { SongBulkActions, QualityInfo, useSelectedFields } from '../common'
import config from '../config'
import ExpandInfoDialog from '../dialogs/ExpandInfoDialog'

const useStyles = makeStyles((theme) => ({
  listRoot: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    backgroundColor: 'transparent',
    '& .RaList-main': {
      minWidth: 0,
      width: '100%',
      maxWidth: '100%',
    },
    '& .RaListToolbar-toolbar': {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      minHeight: 44,
      padding: '0 0 12px',
    },
    '& form': {
      margin: 0,
      minHeight: 'auto',
      display: 'flex',
      alignItems: 'center',
      gap: 8,
    },
    '& form .MuiFormControl-root': {
      margin: 0,
    },
    '& .MuiOutlinedInput-root': {
      height: 40,
      borderRadius: 9999,
      backgroundColor: 'rgba(255, 255, 255, 0.055)',
      backdropFilter: 'blur(14px)',
      WebkitBackdropFilter: 'blur(14px)',
      boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.08)',
    },
    '& .MuiOutlinedInput-input': {
      paddingTop: 9,
      paddingBottom: 9,
      fontSize: 14,
    },
    '& .MuiOutlinedInput-notchedOutline': {
      borderColor: 'rgba(255, 255, 255, 0.1)',
    },
    [theme.breakpoints.down('xs')]: {
      '& .RaListToolbar-toolbar': {
        alignItems: 'center',
        flexWrap: 'nowrap',
        gap: 8,
        padding: '0 0 10px',
      },
      '& form': {
        flex: '1 1 0%',
        minWidth: 0,
      },
      '& form .MuiFormControl-root': {
        width: '100%',
      },
    },
  },
  glassCard: {
    minWidth: 0,
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    background:
      'radial-gradient(ellipse 80% 180px at 15% 0%, rgba(255, 102, 0, 0.11), transparent 70%), linear-gradient(165deg, rgba(28, 28, 32, 0.72) 0%, rgba(15, 15, 18, 0.85) 100%) !important',
    backdropFilter: 'blur(22px) saturate(145%)',
    WebkitBackdropFilter: 'blur(22px) saturate(145%)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    boxShadow:
      '0 24px 60px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    '& .MuiTablePagination-toolbar': {
      borderTop: '1px solid rgba(255, 255, 255, 0.06)',
      backgroundColor: 'rgba(255, 255, 255, 0.025)',
      flexWrap: 'wrap',
    },
    [theme.breakpoints.down('xs')]: {
      background: 'transparent !important',
      backdropFilter: 'none',
      WebkitBackdropFilter: 'none',
      border: 'none',
      boxShadow: 'none',
      borderRadius: 14,
      overflow: 'visible',
      '& .MuiTablePagination-toolbar': {
        marginTop: 10,
        borderRadius: 12,
        border: '1px solid rgba(255, 255, 255, 0.08)',
        backgroundColor: 'rgba(20, 20, 24, 0.72)',
        paddingLeft: 8,
        paddingRight: 8,
      },
    },
  },
  glassActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: 0,
    minHeight: 'auto',
    flexShrink: 0,
    '& .MuiButton-root': {
      height: 40,
      borderRadius: 9999,
      backgroundColor: 'rgba(255, 255, 255, 0.055)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      padding: '0 16px',
      '&:hover': {
        backgroundColor: 'rgba(255, 102, 0, 0.16)',
        borderColor: 'rgba(255, 102, 0, 0.4)',
      },
    },
    '& .MuiIconButton-root': {
      width: 40,
      height: 40,
      borderRadius: 9999,
      backgroundColor: 'rgba(255, 255, 255, 0.055)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      color: '#FF6600',
      flexShrink: 0,
      '&:hover': {
        backgroundColor: 'rgba(255, 102, 0, 0.16)',
        borderColor: 'rgba(255, 102, 0, 0.4)',
      },
    },
  },
  contextHeader: {
    marginLeft: '3px',
    marginTop: '-2px',
    verticalAlign: 'text-top',
  },
  row: {
    '&:hover': {
      '& $contextMenu': {
        visibility: 'visible',
      },
      '& $ratingField': {
        visibility: 'visible',
      },
    },
  },
  contextMenu: {
    visibility: 'hidden',
  },
  ratingField: {
    visibility: 'hidden',
  },
  chip: {
    margin: 0,
    height: '24px',
  },
}))

const SongFilter = (props) => {
  const classes = useStyles()
  const translate = useTranslate()
  const { permissions } = usePermissions()
  const isAdmin = permissions === 'admin'
  return (
    <Filter {...props} variant={'outlined'}>
      <SearchInput source="title" alwaysOn />
      <ReferenceArrayInput
        label={translate('resources.song.fields.genre')}
        source="genre_id"
        reference="genre"
        perPage={0}
        sort={{ field: 'name', order: 'ASC' }}
        filterToQuery={(searchText) => ({ name: [searchText] })}
      >
        <AutocompleteArrayInput emptyText="-- None --" classes={classes} />
      </ReferenceArrayInput>
      <ReferenceArrayInput
        label={translate('resources.song.fields.grouping')}
        source="grouping"
        reference="tag"
        perPage={0}
        sort={{ field: 'tagValue', order: 'ASC' }}
        filter={{ tag_name: 'grouping' }}
        filterToQuery={(searchText) => ({
          tag_value: [searchText],
        })}
      >
        <AutocompleteArrayInput
          emptyText="-- None --"
          classes={classes}
          optionText="tagValue"
        />
      </ReferenceArrayInput>
      <ReferenceArrayInput
        label={translate('resources.song.fields.mood')}
        source="mood"
        reference="tag"
        perPage={0}
        sort={{ field: 'tagValue', order: 'ASC' }}
        filter={{ tag_name: 'mood' }}
        filterToQuery={(searchText) => ({
          tag_value: [searchText],
        })}
      >
        <AutocompleteArrayInput
          emptyText="-- None --"
          classes={classes}
          optionText="tagValue"
        />
      </ReferenceArrayInput>
      {config.enableFavourites && (
        <NullableBooleanInput
          source="starred"
          label={<FavoriteIcon fontSize={'small'} />}
        />
      )}
      {isAdmin && <NullableBooleanInput source="missing" />}
    </Filter>
  )
}

const SongList = (props) => {
  const classes = useStyles()
  const dispatch = useDispatch()
  const isXsmall = useMediaQuery((theme) => theme.breakpoints.down('xs'))
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('md'))
  useResourceRefresh('song')

  const handleRowClick = (id, basePath, record) => {
    dispatch(setTrack(record))
  }

  const toggleableFields = useMemo(() => {
    return {
      album: isDesktop && <AlbumLinkField source="album" sortByOrder={'ASC'} />,
      artist: <ArtistLinkField source="artist" />,
      composer: <ArtistLinkField source="composer" sortable={false} />,
      albumArtist: <ArtistLinkField source="albumArtist" />,
      trackNumber: isDesktop && (
        <NumberField source="trackNumber" sortable={false} />
      ),
      playCount: isDesktop && (
        <NumberField source="playCount" sortByOrder={'DESC'} />
      ),
      playDate: <DateField source="playDate" sortByOrder={'DESC'} showTime />,
      year: isDesktop && (
        <FunctionField
          source="year"
          render={(r) => r.year || ''}
          sortByOrder={'DESC'}
        />
      ),
      quality: isDesktop && <QualityInfo source="quality" sortable={false} />,
      channels: isDesktop && (
        <NumberField source="channels" sortByOrder={'ASC'} />
      ),
      duration: <DurationField source="duration" />,
      rating: config.enableStarRating && (
        <RatingField
          source="rating"
          sortByOrder={'DESC'}
          resource={'song'}
          className={classes.ratingField}
        />
      ),
      bpm: isDesktop && <NumberField source="bpm" />,
      genre: <TextField source="genre" />,
      mood: isDesktop && (
        <FunctionField
          source="mood"
          render={(r) => r.tags?.mood?.[0] || ''}
          sortable={false}
        />
      ),
      comment: <TextField source="comment" />,
      path: <PathField source="path" />,
      createdAt: (
        <DateField
          source="addedAt"
          sortBy="recently_added"
          label="resources.song.fields.createdAt"
          showTime
        />
      ),
    }
  }, [isDesktop, classes.ratingField])

  const columns = useSelectedFields({
    resource: 'song',
    columns: toggleableFields,
    defaultOff: [
      'composer',
      'channels',
      'bpm',
      'playDate',
      'albumArtist',
      'genre',
      'mood',
      'comment',
      'path',
      'createdAt',
    ],
  })

  return (
    <>
      <List
        {...props}
        classes={{
          root: classes.listRoot,
          content: classes.glassCard,
          actions: classes.glassActions,
        }}
        sort={{ field: 'title', order: 'ASC' }}
        exporter={false}
        bulkActionButtons={isXsmall ? false : <SongBulkActions />}
        actions={<SongListActions />}
        filters={<SongFilter />}
        perPage={40}
        pagination={false}
      >
        <InfiniteSongView>
          {isXsmall ? (
            <SongSimpleList />
          ) : (
            <SongDatagrid
              rowClick={handleRowClick}
              contextAlwaysVisible={!isDesktop}
              classes={{ row: classes.row }}
            >
              <SongTitleField
                source="title"
                showTrackNumbers={false}
                showCoverArt
              />
              {columns}
              <SongContextMenu
                source={'starred_at'}
                sortByOrder={'DESC'}
                sortable={config.enableFavourites}
                className={classes.contextMenu}
                label={
                  config.enableFavourites && (
                    <FavoriteBorderIcon
                      fontSize={'small'}
                      className={classes.contextHeader}
                    />
                  )
                }
              />
            </SongDatagrid>
          )}
        </InfiniteSongView>
      </List>
      <ExpandInfoDialog content={<SongInfo />} />
    </>
  )
}

export default SongList
