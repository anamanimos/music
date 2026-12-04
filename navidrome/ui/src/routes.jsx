import React from 'react'
import { Route } from 'react-router-dom'
import Personal from './personal/Personal'
import Home from './home/Home'
import SearchResults from './search/SearchResults'
import YSearch from './ysearch/YSearch'

const routes = [
  <Route exact path="/home" render={() => <Home />} key={'home'} />,
  <Route
    exact
    path="/search"
    render={() => <SearchResults />}
    key={'search'}
  />,
  <Route exact path="/ysearch" render={() => <YSearch />} key={'ysearch'} />,
  <Route exact path="/personal" render={() => <Personal />} key={'personal'} />,
]

export default routes
