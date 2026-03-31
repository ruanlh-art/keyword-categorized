import * as XLSX from 'xlsx';
import { KeywordData } from '../services/gemini';

export async function parseGSCExcel(file: File): Promise<KeywordData[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        
        // GSC exports usually have "Queries" as the first sheet or a sheet named "Queries"
        const sheetName = workbook.SheetNames.find(name => name.toLowerCase().includes('quer')) || workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];

        const keywords: KeywordData[] = jsonData.map(row => ({
          query: row['Top queries'] || row['Query'] || row['Keyword'] || Object.values(row)[0],
          clicks: Number(row['Clicks'] || 0),
          impressions: Number(row['Impressions'] || 0),
          ctr: parseFloat(row['CTR']?.toString().replace('%', '') || '0'),
          position: Number(row['Position'] || 0)
        })).filter(k => k.query && typeof k.query === 'string');

        resolve(keywords);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}
