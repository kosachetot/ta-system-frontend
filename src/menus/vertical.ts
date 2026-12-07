export default [
  { heading: 'Menus' },
  // Employees outside ICT see only this page
  {
    name: 'My Requests',
    icon: 'mdi-clipboard-text-outline',
    to: { name: 'my-requests' },
    employeeOnly: true,
  },
  {
    name: 'Home',
    ictOnly: true,
    icon: 'mdi-view-dashboard-outline',
    to: { name: 'home' },
  },
  {
    name: 'Requests',
    ictOnly: true,
    icon: 'mdi-clipboard-list-outline',
    to: { name: 'ta-requests' },
  },
  {
    name: 'Audit Trail',
    ictOnly: true,
    icon: 'mdi-history',
    to: { name: 'audit-trail' },
  },
  
]
