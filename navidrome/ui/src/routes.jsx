import React from 'react'
import { Route, Redirect } from 'react-router-dom'
import Personal from './personal/Personal'
import Home from './home/Home'
import SearchResults from './search/SearchResults'

const routes = [
  <Route exact path="/home" render={() => <Home />} key={'home'} />,
  <Route
    exact
    path="/search"
    render={() => <SearchResults />}
    key={'search'}
  />,
  <Route
    exact
    path="/ysearch"
    render={({ location }) => (
      <Redirect to={`/search${location?.search || ''}`} />
    )}
    key={'ysearch'}
  />,
  <Route exact path="/personal" render={() => <Personal />} key={'personal'} />,
]

export default routes
