const base = (id, name, category, city, venue, date, time, price, image, description) => ({
  id, name, category, city, venue, date, time, ticketPrice: price, imageUrl: image,
  description, totalSeats: 80, rows: 8, seatsPerRow: 10,
  bookedSeats: ["A2", "A5", "C3", "C4", "F8", "H10"]
});

export const events = [
  base("event-001","Echoes Live in Mumbai","Music","Mumbai","Jio World Garden","2027-02-14","19:30",2499,"https://images.unsplash.com/photo-1501386761578-eac5c94b800a","A spectacular live music night featuring chart-topping Indian and international acts."),
  base("event-002","CloudScale Tech Summit","Technology","Pune","Symbiosis Convention Centre","2027-02-22","09:30",1299,"https://images.unsplash.com/photo-1540575467063-178a50c2df87","A one-day conference on cloud, DevOps, data engineering, and modern software systems."),
  base("event-003","Pune Marathon Festival","Sports","Pune","Balewadi Stadium","2027-03-01","06:00",799,"https://images.unsplash.com/photo-1552674605-db6ffd4facb5","A community running festival with 5K, 10K, and half-marathon experiences."),
  base("event-004","Design & Business Forum","Business","Bengaluru","KTPO Trade Centre","2027-03-08","10:00",1499,"https://images.unsplash.com/photo-1556761175-b413da4baf72","An executive forum for founders, designers, operators, and product leaders."),
  base("event-005","Laugh Out Loud Night","Comedy","Delhi","The Laugh Store","2027-03-12","20:00",999,"https://images.unsplash.com/photo-1527224538127-2104bb71c51b","An evening of sharp stand-up comedy and emerging talent."),
  base("event-006","React Production Workshop","Workshop","Hyderabad","T-Hub Auditorium","2027-03-18","10:30",1899,"https://images.unsplash.com/photo-1516321318423-f06f85e504b3","A hands-on workshop covering production React architecture and performance."),
  base("event-007","Bollywood Beats Festival","Music","Mumbai","NSCI Dome","2027-03-26","18:30",2999,"https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3","A cinematic Bollywood music festival with live orchestras and dancers."),
  base("event-008","Future Mobility Expo","Technology","Bengaluru","BIEC Exhibition Hall","2027-04-04","11:00",899,"https://images.unsplash.com/photo-1497366754035-f200968a6e72","Explore electric mobility, autonomous systems, and the future of transport."),
  base("event-009","Cricket Night Challenge","Sports","Delhi","Arun Jaitley Stadium","2027-04-12","16:30",1799,"https://images.unsplash.com/photo-1540747913346-19e32dc3e97e","An energetic T20 exhibition night featuring fan-favourite cricket personalities."),
  base("event-010","The Art of Storytelling","Entertainment","Hyderabad","Shilpakala Vedika","2027-04-20","17:00",1199,"https://images.unsplash.com/photo-1503095396549-807759245b35","An immersive evening of spoken word, theatre, music, and visual storytelling.")
];
