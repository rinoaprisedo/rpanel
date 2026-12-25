import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './index.css'
import './store/themeStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
        <Toaster
          position="bottom-right"
          gutter={10}
          toastOptions={{
            duration: 3500,
            style: {
              background: 'rgb(var(--c-card))',
              color: 'rgb(var(--c-text))',
              border: '1px solid rgb(var(--c-border))',
              borderRadius: 0,
              boxShadow: 'none',
              padding: '10px 14px',
              fontSize: '13px',
              fontWeight: 500,
              maxWidth: '380px',
            },
            success: {
              iconTheme: { primary: '#ffffff', secondary: '#166546' },
              style: { background: '#166546', color: '#ffffff', border: '1px solid #166546' },
            },
            error: {
              iconTheme: { primary: '#ffffff', secondary: '#b22e20' },
              style: { background: '#b22e20', color: '#ffffff', border: '1px solid #b22e20' },
            },
            loading: {
              iconTheme: { primary: 'rgb(var(--c-on-primary))', secondary: 'rgb(var(--color-primary-rgb))' },
              style: {
                background: 'rgb(var(--color-primary-rgb))',
                color: 'rgb(var(--c-on-primary))',
                border: '1px solid rgb(var(--color-primary-dark-rgb))',
              },
            },
          }}
        />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
)
