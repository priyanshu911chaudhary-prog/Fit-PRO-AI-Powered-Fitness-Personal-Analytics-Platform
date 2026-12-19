import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface JournalDatePickerProps {
  id: string;
  label: string;
  date: string;
  isToday: boolean;
  onChange: (date: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
}

export function JournalDatePicker({ id, label, date, isToday, onChange, onPrevious, onNext, onToday }: JournalDatePickerProps) {
  return (
    <div className="journal-date-picker">
      <label htmlFor={id}>{label}</label>
      <div>
        <Button type="button" variant="outline" size="icon" onClick={onPrevious} aria-label="Previous day"><ChevronLeft /></Button>
        <Input type="date" id={id} value={date} onChange={(event) => event.target.value && onChange(event.target.value)} />
        <Button type="button" variant="outline" size="icon" onClick={onNext} aria-label="Next day"><ChevronRight /></Button>
        <Button type="button" variant="ghost" size="sm" onClick={onToday} disabled={isToday}>Today</Button>
      </div>
    </div>
  );
}
