export function App() {
  return (
    <>
      <header className="plai-nav">
        <span className="plai-nav-logo">
          {/* hauteur seule : le logo n'est pas carré (ratio 2,56:1) */}
          <img src="/plai-logo.jpg" alt="PLAI" style={{ height: 32, width: 'auto' }} />
          <h1 style={{ font: 'inherit', fontFamily: "'DM Serif Display', serif", fontSize: 20 }}>LivrActif</h1>
        </span>
      </header>
      <main style={{ padding: '2rem', maxWidth: 720, margin: '0 auto' }}>
        <button className="plai-btn" type="button">Ajouter un livre</button>
      </main>
    </>
  )
}
