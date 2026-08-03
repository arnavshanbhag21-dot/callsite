'use client';
import { useState } from 'react';

interface Service { title: string; description: string; }
interface PageConfig { primaryColor: string; heroTitle: string; heroSubtitle: string; aboutText: string; services: Service[]; ctaText: string; }
interface WebsiteRendererProps { businessName: string; pageConfig: PageConfig; onLeadSubmit?: (data: any) => Promise<void>; }

const COLOR_MAP: Record<string, { bg: string, text: string, border: string }> = {
  blue: { bg: 'bg-blue-600 hover:bg-blue-700', text: 'text-blue-600', border: 'border-blue-300' },
  emerald: { bg: 'bg-emerald-600 hover:bg-emerald-700', text: 'text-emerald-600', border: 'border-emerald-300' },
  rose: { bg: 'bg-rose-600 hover:bg-rose-700', text: 'text-rose-600', border: 'border-rose-300' },
  amber: { bg: 'bg-amber-600 hover:bg-amber-700', text: 'text-amber-600', border: 'border-amber-300' }
};

export default function WebsiteRenderer({ businessName, pageConfig, onLeadSubmit }: WebsiteRendererProps) {
  const theme = COLOR_MAP[pageConfig.primaryColor] || COLOR_MAP.blue;
  const [formData, setFormData] = useState({ name: '', email: '', phone: '', message: '' });

  return (
    <div className="bg-slate-50 min-h-screen text-slate-900 font-sans">
      <nav className="flex justify-between items-center p-6 bg-white shadow-sm sticky top-0 z-50">
        <span className="text-xl font-bold">{businessName}</span>
        <a href="#contact" className={`px-4 py-2 rounded-lg text-white font-medium ${theme.bg}`}>Contact Now</a>
      </nav>
      <header className="max-w-4xl mx-auto px-6 py-24 text-center">
        <h1 className="text-5xl font-extrabold mb-6 tracking-tight">{pageConfig.heroTitle}</h1>
        <p className="text-xl text-slate-600 max-w-2xl mx-auto mb-8">{pageConfig.heroSubtitle}</p>
        <a href="#contact" className={`px-8 py-4 rounded-xl text-lg font-semibold text-white ${theme.bg}`}>{pageConfig.ctaText}</a>
      </header>
      <section className="bg-white py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">Our Services</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {pageConfig.services.map((service, i) => (
              <div key={i} className="p-6 border border-slate-100 rounded-2xl shadow-sm">
                <h3 className={`text-xl font-bold mb-3 ${theme.text}`}>{service.title}</h3>
                <p className="text-slate-600 leading-relaxed">{service.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section id="contact" className="max-w-md mx-auto py-20 px-6">
        <h2 className="text-3xl font-bold text-center mb-6">Get In Touch</h2>
        <form className="space-y-4 bg-white p-8 border rounded-2xl shadow-sm">
          <input type="text" placeholder="Your Name" className="w-full p-3 border rounded-xl" required />
          <input type="email" placeholder="Email Address" className="w-full p-3 border rounded-xl" required />
          <textarea placeholder="How can we help?" className="w-full p-3 border rounded-xl h-32" required></textarea>
          <button type="submit" className={`w-full py-3 rounded-xl font-bold text-white ${theme.bg}`}>Send Message</button>
        </form>
      </section>
    </div>
  );
}
