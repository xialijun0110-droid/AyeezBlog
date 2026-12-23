<script setup>
import Header from './components/header.vue'
import Footer from './components/Footer.vue'
</script>

<template>
  <div class="app-root">
    <Header />
    <main class="app-main">
      <router-view :key="$route.path" />
    </main>
    <Footer />
  </div>
</template>
