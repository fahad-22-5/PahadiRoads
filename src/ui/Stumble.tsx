import { Component, type ReactNode } from 'react'

/** React clears the page when something breaks. This says so, where there would otherwise be nothing at all. */
export class Stumble extends Component<{ children: ReactNode }, { fell: boolean }> {
  state = { fell: false }
  static getDerivedStateFromError() {
    return { fell: true }
  }
  componentDidCatch(e: unknown) {
    console.error(e)
  }
  render() {
    if (!this.state.fell) return this.props.children
    return (
      <>
        <div className="loading" data-show />
        <div className="title" data-show role="alert">
          <h1>Pahadi Roads</h1>
          <p>Something broke on the way. Your ride is saved: refresh the page to carry on.</p>
        </div>
      </>
    )
  }
}
