// Written by hand from the text of model/*.c4 by the rule in README.md, never copied from LikeC4 output. An arrow is `from > to: labels`.
export interface ExpectedView { boxes: string[]; containers: string[]; arrows: string[] }

export const expectedViews: Record<string, ExpectedView> = {
  overview: {
    boxes: ['Viewer', 'Mail Relay', 'Render Studio'],
    containers: [],
    arrows: [
      'Viewer > Render Studio: uploads a script',
      'Render Studio > Mail Relay: sends the movie',
      'Mail Relay > Viewer: delivers',
    ],
  },
  inside: {
    boxes: ['Viewer', 'Mail Relay', 'Upload Page', 'Job Desk', 'Job Queue', 'Frame Store', 'Render Worker'],
    containers: ['Render Studio'],
    arrows: [
      'Viewer > Upload Page: uploads a script',
      'Upload Page > Job Desk: submits',
      'Job Desk > Job Queue: queues a job',
      'Render Worker > Job Queue: takes a job',
      'Render Worker > Frame Store: writes frames, reads frames',
      'Render Worker > Mail Relay: sends the movie',
      'Mail Relay > Viewer: delivers',
    ],
  },
  worker: {
    boxes: ['Shot Planner', 'Frame Painter', 'Movie Encoder', 'Job Queue', 'Frame Store', 'Mail Relay'],
    containers: ['Render Worker'],
    arrows: [
      'Shot Planner > Job Queue: takes a job',
      'Shot Planner > Frame Painter: sends shots',
      'Frame Painter > Frame Store: writes frames',
      'Movie Encoder > Frame Store: reads frames',
      'Movie Encoder > Mail Relay: sends the movie',
    ],
  },
};

/** The one colour the model gives as a value. The others are LikeC4's own tokens. */
export const teal = { value: '#0f766e', elements: ['Upload Page', 'Job Desk', 'Render Worker', 'Shot Planner', 'Frame Painter', 'Movie Encoder'] };
