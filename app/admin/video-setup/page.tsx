import type { ReactNode } from "react";

function Command({ children }: { children: ReactNode }) {
  return (
    <pre className="bg-gray-100 rounded-lg px-4 py-3 mt-2 text-sm overflow-x-auto">
      {children}
    </pre>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="bg-gray-100 rounded px-1.5 py-0.5 text-sm">
      {children}
    </code>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="pl-2 font-medium text-[17px]">
      {title}
      <div className="font-normal text-[15px] text-gray-700 mt-1">
        {children}
      </div>
    </li>
  );
}

function Part({
  title,
  when,
  children,
}: {
  title: string;
  when: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col md:flex-row gap-4 md:gap-10 border-t border-gray-200 pt-7 mb-8">
      <div className="md:w-52 shrink-0">
        <h2 className="text-xl font-medium">{title}</h2>
        <p className="text-sm text-gray-500 mt-1">{when}</p>
      </div>
      <ol className="flex-1 min-w-0 list-decimal pl-6 flex flex-col gap-6">
        {children}
      </ol>
    </section>
  );
}

export default function VideoSetupPage() {
  return (
    <main className="min-h-screen p-4 md:p-8 max-w-5xl mx-auto">
      <a
        href="/admin/dashboard"
        className="text-sm text-gray-500 hover:text-black mb-6 inline-block"
      >
        ← Dashboard
      </a>
      <h1 className="text-2xl font-medium">Set up the video timer</h1>
      <p className="text-gray-600 text-[15px] mt-1 mb-8 max-w-2xl">
        For anyone helping on race day. You need a computer, a camera and a
        tripod. If something fails, start the race with the manual timer
        instead.
      </p>

      <Part title="Prepare the computer" when="Once per computer, at home">
        <Step title="Download the bib detector">
          Get it from{" "}
          <a
            href="https://github.com/sylmester/bib-detector"
            className="underline hover:text-black"
          >
            github.com/sylmester/bib-detector
          </a>{" "}
          and open a terminal in its folder.
        </Step>
        <Step title="Install it">
          You need Python first. Then run:
          <Command>pip install -r requirements.txt</Command>
        </Step>
        <Step title="Add the bib model">
          Ask an organizer for the file <Code>best.pt</Code> and put it in the{" "}
          <Code>models</Code> folder.
        </Step>
        <Step title="Add the website address and key">
          Open <Code>config.yaml</Code>. Set <Code>website_url</Code> to{" "}
          <Code>https://nybrorunclub.dk</Code> and fill in{" "}
          <Code>timer_api_key</Code>. An organizer has the key. Don&apos;t share
          it.
        </Step>
      </Part>

      <Part title="Set up at the course" when="Race day, before runners arrive">
        <Step title="Place the camera">
          Put it on a tripod, a little above head height, facing the runners.
          Keep the sun behind it and spectators out of the picture.
        </Step>
        <Step title="Choose the race and the camera">
          Copy the race id from the timer page into <Code>race_id</Code>, and
          set <Code>live</Code> to <Code>true</Code>. If the wrong camera opens,
          change <Code>camera_index</Code> to 1 or 2.
        </Step>
        <Step title="Start the detector">
          <Command>python main.py</Command>
          <p className="mt-2">A window opens with the camera picture.</p>
        </Step>
        <Step title="Mark the finish line">
          The red line in the picture must lie across the course where laps are
          counted. To move it, press q, change the two points in{" "}
          <Code>finish_line</Code> and start the detector again.
        </Step>
        <Step title="Check the connection">
          The timer page should say Detector connected. Walk across the line
          with a bib: the detector&apos;s terminal prints the number it read.
          Crossings before the start are never counted.
        </Step>
      </Part>

      <Part title="During the race" when="Two people is comfortable">
        <Step title="Start the race on the timer page">
          Press Start race with video at the same moment as the start signal.
          If the distances have their own start times, press Start for each one
          when it goes.
        </Step>
        <Step title="Review detections as they come in">
          Look at the picture, type the bib and save. Choose Not a runner for
          anyone else.
        </Step>
        <Step title="Add runners the camera missed">
          Type the bib under Add a lap by hand. If the runner passed a while
          ago, also type the race time they crossed the line.
        </Step>
        <Step title="Switch if video struggles">
          Press Switch to manual timer and type the bibs yourself. Laps already
          recorded are kept.
        </Step>
        <Step title="End the race and delete the pictures">
          Press End race, finish the last reviews, then press Delete pictures.
          The detector keeps its own copies on the computer, so also delete the{" "}
          <Code>finishers</Code> and <Code>review</Code> folders inside{" "}
          <Code>results</Code>.
        </Step>
      </Part>
    </main>
  );
}
