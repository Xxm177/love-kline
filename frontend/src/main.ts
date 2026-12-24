import { createApp } from 'vue'
import App from './App.vue'
import PublicApp from './PublicApp.vue'
import './styles/main.css'

createApp(import.meta.env.MODE === 'public' ? PublicApp : App).mount('#app')
